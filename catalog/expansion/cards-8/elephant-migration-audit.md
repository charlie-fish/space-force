# Elephants and Migration: actual power use

Count the Elephants decision and all Migration resolutions between each selected Migration and the next Event selection. Verify the expected actor counts for the recorded rule version. Applied means a non-skipped additional two-system redistribution; this does not claim an independent causal effect on wins.

The original pre-expansion.12 policy did not opt into Migration. Expansion.12 and .13 use the existing public Migration planner to opt in when it finds a beneficial redistribution, subject to its unchanged Reserve/slot checks. The unchanged expansion.13 policy does not choose restored Migration immunity. Even when selected, a copy can be declined later if preceding redistributions remove its benefit.

| Build | Players | Elephants appearances | Migration selected | Power decision offered | Duplicate uses | As selector | As non-selector | Extra redistributions applied |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 3.0.0-expansion.12 | 2 | 72 | 28 | 27 | 26 | 15 | 11 | 26 |
| 3.0.0-expansion.12 | 3 | 72 | 33 | 29 | 25 | 13 | 12 | 25 |
| 3.0.0-expansion.12 | 4 | 96 | 26 | 23 | 22 | 6 | 16 | 22 |
| 3.0.0-expansion.12 | 5 | 60 | 16 | 12 | 11 | 5 | 6 | 11 |
| 3.0.0-expansion.12 | 6 | 72 | 18 | 17 | 17 | 3 | 14 | 17 |
| 3.0.0-expansion.12 | 7 | 84 | 27 | 21 | 20 | 3 | 17 | 20 |
| 3.0.0-expansion.13 | 2 | 72 | 28 | 27 | 26 | 15 | 11 | 26 |
| 3.0.0-expansion.13 | 3 | 72 | 33 | 29 | 25 | 13 | 12 | 25 |
| 3.0.0-expansion.13 | 4 | 96 | 26 | 23 | 22 | 6 | 16 | 22 |
| 3.0.0-expansion.13 | 5 | 60 | 16 | 12 | 11 | 5 | 6 | 11 |
| 3.0.0-expansion.13 | 6 | 72 | 18 | 17 | 17 | 3 | 14 | 17 |
| 3.0.0-expansion.13 | 7 | 84 | 27 | 21 | 20 | 3 | 17 | 20 |

A power decision is absent if both slots were already spent or the player had no Reserve rocket. All games, decisions and selected systems are retained in elephant-migration-audit.json. These are computer-policy observations, not a claim about optimal human play.
