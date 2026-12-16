"""First training run: MobileNetV3-Small, two heads (grade A/B/C and crop), then ONNX export.

NOT YET RUN by anyone. Written from the torch/torchvision docs. Expect to fix small errors on the first
Colab run; that is part of the task. Run it on Google Colab (free GPU), not on a laptop.

Colab:  !pip -q install onnx onnxruntime scikit-learn
        !python -m ml.grading.train --splits splits.csv --images data/raw --out out/
Input:  splits.csv from make_splits (file,lot_id,crop,grade,split); images under --images.
Output: out/grader.onnx, out/grader.pt (weights), out/meta.json (temperature, class names), printed macro-F1 and confusion matrix.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
import pandas as pd
import torch
import torch.nn as nn
from PIL import Image
from sklearn.metrics import confusion_matrix, f1_score
from torch.utils.data import DataLoader, Dataset
from torchvision import models, transforms

GRADES, CROPS = ["A", "B", "C"], ["tomato", "mango", "papaya", "apple", "other"]
MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]  # ImageNet numbers, the backbone expects them
IGNORE = -100  # CrossEntropyLoss skips this label: "other" photos have no grade


class Photos(Dataset):
    def __init__(self, df, root, train):
        self.df, self.root = df.reset_index(drop=True), Path(root)
        aug = [transforms.RandomHorizontalFlip(), transforms.ColorJitter(0.2, 0.2)] if train else []
        self.tf = transforms.Compose([transforms.Resize((224, 224)), *aug, transforms.ToTensor(), transforms.Normalize(MEAN, STD)])

    def __len__(self):
        return len(self.df)

    def __getitem__(self, i):
        r = self.df.iloc[i]
        x = self.tf(Image.open(self.root / r["file"]).convert("RGB"))
        grade = GRADES.index(r["grade"]) if isinstance(r["grade"], str) and r["grade"] else IGNORE
        return x, grade, CROPS.index(r["crop"])


class Grader(nn.Module):
    def __init__(self):
        super().__init__()
        m = models.mobilenet_v3_small(weights=models.MobileNet_V3_Small_Weights.DEFAULT)
        self.features, self.pool = m.features, m.avgpool
        for p in self.features.parameters():  # first run: backbone frozen, only the two heads learn
            p.requires_grad = False
        self.grade, self.crop = nn.Linear(576, len(GRADES)), nn.Linear(576, len(CROPS))

    def forward(self, x):
        z = self.pool(self.features(x)).flatten(1)
        return self.grade(z), self.crop(z)


def collect(model, loader, dev):
    model.eval()
    g, c, yg, yc = [], [], [], []
    with torch.no_grad():
        for x, a, b in loader:
            lg, lc = model(x.to(dev))
            g.append(lg.cpu()); c.append(lc.cpu()); yg.append(a); yc.append(b)
    return torch.cat(g), torch.cat(c), torch.cat(yg), torch.cat(yc)


def fit_temperature(logits, y):
    """One number T so that softmax(logits / T) is honest about its confidence (calibration)."""
    keep = y != IGNORE
    t = nn.Parameter(torch.ones(1))
    opt = torch.optim.LBFGS([t], lr=0.1, max_iter=50)

    def closure():
        opt.zero_grad()
        loss = nn.functional.cross_entropy(logits[keep] / t, y[keep])
        loss.backward()
        return loss

    opt.step(closure)
    return float(t.detach())


class Export(nn.Module):
    """Bakes the temperature in, so the app only ever sees probabilities."""
    def __init__(self, model, temp):
        super().__init__()
        self.model, self.temp = model, temp

    def forward(self, x):
        g, c = self.model(x)
        return torch.softmax(g / self.temp, 1), torch.softmax(c, 1)


def main(splits, images, out, epochs=8):
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    df = pd.read_csv(splits)
    loaders = {s: DataLoader(Photos(df[df.split == s], images, s == "train"), batch_size=32, shuffle=s == "train")
               for s in ("train", "val")}
    model = Grader().to(dev)
    opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=1e-3)
    ce = nn.CrossEntropyLoss(ignore_index=IGNORE)
    for ep in range(epochs):
        model.train()
        for x, yg, yc in loaders["train"]:
            lg, lc = model(x.to(dev))
            loss = ce(lg, yg.to(dev)) + ce(lc, yc.to(dev))
            opt.zero_grad(); loss.backward(); opt.step()
        g, c, yg, yc = collect(model, loaders["val"], dev)
        keep = yg != IGNORE
        f1 = f1_score(yg[keep], g[keep].argmax(1), average="macro")
        print(f"epoch {ep + 1}: val macro-F1 (grade) = {f1:.3f}")
    print("confusion matrix (rows = true A,B,C; columns = predicted):")
    print(confusion_matrix(yg[keep], g[keep].argmax(1)))
    temp = fit_temperature(g, yg)
    print("temperature T =", round(temp, 3))

    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    model.eval().cpu()
    wrapper, dummy = Export(model, temp).eval(), torch.randn(1, 3, 224, 224)
    torch.onnx.export(wrapper, dummy, out / "grader.onnx", input_names=["image"],
                      output_names=["grade_probs", "crop_probs"], opset_version=17)
    torch.save(model.state_dict(), out / "grader.pt")  # lets ml.grading.export_onnx re-export without training again
    (out / "meta.json").write_text(json.dumps({"temperature": temp, "grades": GRADES, "crops": CROPS, "mean": MEAN, "std": STD}))
    # sanity: the ONNX file must give the same answer as torch, or the export is broken
    sess = ort.InferenceSession(str(out / "grader.onnx"))
    got = sess.run(None, {"image": dummy.numpy()})[0]
    want = wrapper(dummy)[0].detach().numpy()
    print("onnx matches torch:", np.allclose(got, want, atol=1e-4))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--splits", required=True)
    ap.add_argument("--images", required=True)
    ap.add_argument("--out", default="out")
    ap.add_argument("--epochs", type=int, default=8)
    a = ap.parse_args()
    main(a.splits, a.images, a.out, a.epochs)
