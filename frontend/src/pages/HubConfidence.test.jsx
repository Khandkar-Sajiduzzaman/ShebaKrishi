import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LangProvider } from "../i18n";
import HubGrading from "./HubGrading";
import HubNewLot from "./HubNewLot";
import { createLot } from "../lib/hubLots";

vi.mock("../lib/auth", () => ({ useAuth: () => ({ token: "hub-token" }) }));
const ai = { modelVersion: "mobilenetv3-small-v1", probabilities: { A: .48, B: .46, C: .06 },
  confidence: .48, cropCheck: { declared: "apple", predicted: "apple", confidence: .96 },
  decidedBy: "model", reason: "ab_ambiguous" };
const fixture = { id: "L-1001", crop: "apple", farmerId: "F-101", weightG: 10000, state: "needs_review",
  grade: null, gradeResult: ai, aiGradeResult: ai };
const ok = data => ({ ok: true, json: async () => data });
let fetchMock;
beforeEach(() => {
  localStorage.removeItem("lang");
  vi.stubEnv("VITE_API_URL", "http://example.test");
  vi.stubGlobal("fetch", fetchMock = vi.fn());
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL() { return "blob:test-photo"; }
    static revokeObjectURL() {}
  });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

function open() {
  return render(<MemoryRouter initialEntries={["/hub/lots/L-1001"]}><LangProvider>
    <Routes><Route path="/hub/lots/:lotId" element={<HubGrading/>}/></Routes>
  </LangProvider></MemoryRouter>);
}

describe("live grading confidence and agent check", () => {
  it("blocks publishing until agent confirms, sends reason, retains AI evidence", async () => {
    let lot = fixture;
    fetchMock.mockImplementation(async (url, init) => {
      if (url.endsWith("/photo")) return { ok: true, blob: async () => new Blob(["jpg"]) };
      if (url.endsWith("/gradcam")) {
        expect(init.headers.Authorization).toBe("Bearer hub-token");
        return ok({ heatmaps: [{grade:"A",probability:.48,hasSignal:true,pngBase64:"abc"},
          {grade:"B",probability:.46,hasSignal:true,pngBase64:"def"}] });
      }
      if (url.endsWith("/review")) {
        expect(init.headers.Authorization).toBe("Bearer hub-token");
        expect(JSON.parse(init.body)).toEqual({ grade: "B", reason: "Minor bruises" });
        lot = { ...fixture, state: "graded", grade: "B", gradeResult: { decidedBy: "agent", grade: "B", reason: "Minor bruises" }};
        return ok({ state: "graded" });
      }
      return ok(lot);
    });
    open();
    await screen.findByText("Human review required");
    expect(screen.getByText(/Grades A and B are only 2 percentage points apart/)).toBeInTheDocument();
    expect(await screen.findByAltText("Grad-CAM for grade A")).toHaveAttribute("src", "data:image/png;base64,abc");
    expect(screen.getByAltText("Grad-CAM for grade B")).toHaveAttribute("src", "data:image/png;base64,def");
    expect(screen.getByRole("meter", { name: "Grade A" })).toHaveAttribute("aria-valuenow", "48");
    expect(screen.queryByRole("button", { name: "Publish to buyers" })).not.toBeInTheDocument();
    const user = userEvent.setup();
    const confirm = screen.getByRole("button", { name: "Confirm agent grade" });
    expect(confirm).toBeDisabled();
    await user.click(screen.getByRole("radio", { name: "B" }));
    await user.type(screen.getByRole("textbox", { name: "Review reason" }), "Minor bruises");
    expect(confirm).toBeDisabled();
    await user.click(screen.getByRole("checkbox"));
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    expect(await screen.findByText("Agent verified")).toBeInTheDocument();
    expect(screen.getByRole("meter", { name: "Grade A" })).toHaveAttribute("aria-valuenow", "48");
    expect(screen.getByRole("button", { name: "Publish to buyers" })).toBeEnabled();
    expect(screen.queryByAltText("Grad-CAM for grade A")).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith("/gradcam"))).toHaveLength(1);
  });

  it.each([
    ["A",{A:.70,B:.25,C:.05}], ["B",{A:.20,B:.75,C:.05}], ["C",{A:.15,B:.15,C:.70}],
    ["C",{A:.03,B:.48,C:.49}], ["A",{A:.49,B:.03,C:.48}]
  ])("accepts grade %s without unnecessary review", async (g, probs) => {
    const accepted = {...ai, reason:null, grade:g, confidence:probs[g],probabilities:probs};
    fetchMock.mockImplementation(async url => url.endsWith("/photo") ?
      {ok:true,blob:async()=>new Blob(["jpg"])} : ok({...fixture,state:"graded",grade:g,gradeResult:accepted,aiGradeResult:accepted}));
    open();
    expect(await screen.findByRole("button",{name:"Publish to buyers"})).toBeEnabled();
    expect(fetchMock.mock.calls.some(([url])=>url.endsWith("/gradcam"))).toBe(false);
  });

  it("model unavailable does not invent probabilities or expose publish", async () => {
    const unavailable = { ...ai, modelVersion: "unavailable", probabilities: null, reason: "model_unavailable" };
    fetchMock.mockImplementation(async url => url.endsWith("/photo") ?
      { ok: true, blob: async () => new Blob(["jpg"]) } :
      ok({ ...fixture, gradeResult: unavailable, aiGradeResult: unavailable }));
    open();
    expect(await screen.findByText("No model probabilities available.")).toBeInTheDocument();
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Publish to buyers" })).not.toBeInTheDocument();
  });

  it("still allows manual review if Grad-CAM fails", async () => {
    fetchMock.mockImplementation(async url => {
      if (url.endsWith("/photo")) return { ok:true, blob:async()=>new Blob(["jpg"]) };
      if (url.endsWith("/gradcam")) throw new Error("unavailable");
      return ok(fixture);
    });
    open();
    await screen.findByText(/Heatmaps unavailable/);
    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: "B" }));
    await user.type(screen.getByRole("textbox", { name: "Review reason" }), "Checked");
    await user.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("button", { name: "Confirm agent grade" })).toBeEnabled();
  });

  it("creates a live lot from an uploaded JPEG and uses the returned lot ID", async () => {
    fetchMock.mockImplementation(async (url, init) => {
      if (url.endsWith("/hubs/me/farmers")) return ok([{ id: "F-101", en: "Rahim", bn: "রহিম" }]);
      if (url.endsWith("/hubs/me/today")) return ok({ lots: 1, kg: 10, farmers: 1 });
      expect(url).toBe("http://example.test/api/v1/lots");
      expect(init.body.get("crop")).toBe("tomato");
      expect(init.body.get("farmerId")).toBe("F-101");
      expect(init.body.get("photo").name).toBe("fruit.jpg");
      return ok({ id: "L-987", state: "needs_review" });
    });
    render(<MemoryRouter initialEntries={["/hub"]}><LangProvider><Routes>
      <Route path="/hub" element={<HubNewLot/>}/>
      <Route path="/hub/lots/L-987" element={<h1>Created L-987</h1>}/>
    </Routes></LangProvider></MemoryRouter>);
    await screen.findByRole("option", { name: "Rahim, F-101" });
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText("Take or upload a photo"), new File(["jpg"], "fruit.jpg", { type: "image/jpeg" }));
    await user.click(screen.getByRole("button", { name: "Grade this lot" }));
    expect(await screen.findByRole("heading", { name: "Created L-987" })).toBeInTheDocument();
  });

  it("sends a multipart file and stable idempotency key without JSON content type", async () => {
    fetchMock.mockResolvedValue(ok({ id: "L-1" }));
    const file = new File(["jpg"], "fruit.jpg", { type: "image/jpeg" });
    await createLot({ clientLotId: "test-key", farmerId: "F-101", crop: "apple", kg: "10", photo: file }, "hub-token");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://example.test/api/v1/lots");
    expect(init.headers).toEqual({ Authorization: "Bearer hub-token", "Idempotency-Key": "test-key" });
    expect(init.body.get("photo").name).toBe("fruit.jpg");
    expect(init.body.get("clientLotId")).toBe("test-key");
  });
});
