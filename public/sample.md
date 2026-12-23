---
title: Q4 Product Analysis
author: Claude
date: 2026-12-18
status: Draft
tags: analytics, growth
---

# Q4 Product Analysis

A tour of **Marklume** using a realistic AI-written report. Click any heading to fold its section, select text to highlight it, press <kbd>F</kbd> for focus mode and <kbd>⌘K</kbd> for the command palette.

> [!NOTE]
> Everything here renders locally in your browser. Nothing is uploaded.

## Executive summary

Weekly active users grew **18%** quarter over quarter, driven mostly by the new onboarding flow. Retention improved at every cohort age, but *support volume* rose faster than usage, which needs attention before the next launch.

> [!TIP]
> Skim the headings in the **Outline** tab, or press <kbd>⌘K</kbd> and type a heading to jump straight to it.

### Key metrics

| Metric | Q3 | Q4 | Change |
| :-- | --: | --: | --: |
| Weekly active users | 41,200 | 48,600 | **+18.0%** |
| 30-day retention | 34% | 39% | +5 pts |
| Median time to value | 11 min | 6 min | −45% |
| Support tickets / 1k users | 22 | 31 | +41% |

### What we checked

- [x] Funnel conversion by acquisition channel
- [x] Cohort retention (weeks 1–12)
- [ ] Pricing-page experiment (needs another week of data)
- [ ] Churn interviews

## Growth model

We model weekly growth as the relative change in active users:

$$
g_t = \frac{U_t - U_{t-1}}{U_{t-1}}, \qquad
\bar g = \frac{1}{n}\sum_{t=1}^{n} g_t \approx 0.0165
$$

Compounded over 13 weeks that gives $(1+\bar g)^{13} - 1 \approx 23.7\%$, higher than the observed 18%, so growth was front-loaded.

## Architecture

The new onboarding service sits between the client and the existing API:

```mermaid
flowchart LR
    A[Client] -->|events| B(Onboarding service)
    B --> C{Experiment?}
    C -->|variant A| D[Checklist flow]
    C -->|variant B| E[Guided tour]
    D --> F[(Analytics)]
    E --> F
```

And the activation sequence:

```mermaid
sequenceDiagram
    participant U as User
    participant S as Service
    participant A as Analytics
    U->>S: Sign up
    S-->>U: Show first task
    U->>S: Complete task
    S->>A: activation event
    Note over S,A: Counted once per user
```

## Implementation notes

The activation event is derived like this:

```python
from datetime import timedelta

def is_activated(user, events):
    """A user is activated if they finish a task within 24h of signing up."""
    deadline = user.signed_up_at + timedelta(hours=24)
    return any(e.kind == "task_completed" and e.at <= deadline for e in events)
```

```bash
# re-run the cohort export
python export_cohorts.py --weeks 12 --out cohorts.csv
```

> [!WARNING]
> The retention numbers exclude users who signed up through the partner programme, because that data arrives a week late.

<details>
<summary>Methodology details</summary>

Cohorts are weekly, anchored on first activation. Retention is the share of the cohort with at least one session in the target week. Bots are filtered with the standard heuristics.

</details>

## Risks and next steps

1. **Support load.** Ticket volume per user is up 41%. Most tickets are about the new checklist.
2. **Experiment quality.** The pricing test has too little data to call.
3. **Data freshness.** Partner-programme data lags by a week.

> [!IMPORTANT]
> Decision needed by Friday: ship the guided tour to 100% of new users, or keep the 50/50 split for another sprint.

### Footnotes and more

Retention is measured as a rolling 7-day window[^1]. Formulas like H~2~O and x^2^ work, and so do ==marked== phrases.

[^1]: A user counts as retained if they have at least one session in the seven days ending on the measurement date.
