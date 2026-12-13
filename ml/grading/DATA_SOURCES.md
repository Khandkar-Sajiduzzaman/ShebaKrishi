# Data sources for the photo set

Fill one row per source. A source with no licence line does not go into training.

| Source | What we took | How many photos | Licence / permission | Who collected | Date |
|---|---|---|---|---|---|
| AFruitDB, "A Dataset of Common Asian Fruits for Quality Grading and Biodiversity Research" (Mendeley Data), Mojumdar et al. | Apple, Mango, Papaya, Tomato; 1st/2nd/3rd grade = A/B/C | Apple 198/172/112, Mango 251/250/117, Papaya 152/147/152, Tomato 145/231/126 (A/B/C, before duplicate removal) | CC BY 4.0 (copy the licence text from the dataset page when you download) | Mojumdar et al. | Downloaded 13 Dec 2026 |
| Own photos at Karwan Bazar | the same four crops, grades A, B and C | 0 so far: take 30 to 50 per crop | Taken by the team | Mahir | |

| Kaggle - Fruit Images for Object Detection | Banana and orange, other class | Pending import count | CC0 Public Domain | Muhammed Buyukkinaci (dataset uploader) | 14 Dec 2026 |

Rules:
- Credit AFruitDB wherever the demo or deck shows results: "Mojumdar et al., AFruitDB, Mendeley Data, CC BY 4.0".
- One dataset per crop. Never mix sources inside one crop's grades.
- AFruitDB photos come from a few shooting sessions, so the score on them is optimistic. The team's own bazaar photos (30 to 50 per crop) are the real test set. Report the score on them separately.
- Grades here are freshness grades (see README.md). Our own photos must be graded by the same rule.
- Record how many photos came from each source. The demo must be able to say where the data came from.
