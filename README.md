<div align="center">

<a href="https://ats.nexvra.in">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://capsule-render.vercel.app/api?type=cylinder&color=0:070A0F,45:111B27,100:3A1B15&height=340&section=header&text=AI%20CAREER%20ANALYSIS&fontSize=50&fontColor=F5F1E8&fontAlign=50&fontAlignY=42&desc=Past%20the%20machine%20that%20reads%20your%20resume.&descSize=20&descAlign=50&descAlignY=64&animation=fadeIn&stroke=FF5C35&strokeWidth=2">
    <source media="(prefers-color-scheme: light)" srcset="https://capsule-render.vercel.app/api?type=cylinder&color=0:F7F3EA,55:DDE8E2,100:FFD7C8&height=340&section=header&text=AI%20CAREER%20ANALYSIS&fontSize=50&fontColor=15191D&fontAlign=50&fontAlignY=42&desc=Past%20the%20machine%20that%20reads%20your%20resume.&descSize=20&descAlign=50&descAlignY=64&animation=fadeIn&stroke=E8431B&strokeWidth=2">
    <img src="https://capsule-render.vercel.app/api?type=cylinder&color=0:070A0F,45:111B27,100:3A1B15&height=340&section=header&text=AI%20CAREER%20ANALYSIS&fontSize=50&fontColor=F5F1E8&fontAlign=50&fontAlignY=42&desc=Past%20the%20machine%20that%20reads%20your%20resume.&descSize=20&descAlign=50&descAlignY=64&animation=fadeIn&stroke=FF5C35&strokeWidth=2" width="100%" alt="AI Career Analysis — Past the machine that reads your resume">
  </picture>
</a>

# ATS·LAB

### Evidence in. Direction out.

**A full-stack career readiness workspace that grades resumes against real job posts, ranks fresher opportunities by skill fit, and turns the gaps into focused interview practice.**

<img src="https://readme-typing-svg.demolab.com?font=IBM+Plex+Mono&weight=500&size=18&duration=2400&pause=700&color=FF5C35&center=true&vCenter=true&multiline=true&repeat=true&width=900&height=76&lines=Parse+the+resume.%3BRead+the+evidence.%3BRehearse+the+next+move." alt="Parse the resume. Read the evidence. Rehearse the next move.">

<a href="https://ats.nexvra.in"><img src="https://img.shields.io/badge/OPEN_LIVE_APP-FF5C35?style=for-the-badge&labelColor=11151D" alt="Open live app"></a>
<a href="https://ats.nexvra.in/admin/login"><img src="https://img.shields.io/badge/ADMIN_LOGIN-11151D?style=for-the-badge&labelColor=11151D&color=394452" alt="Admin login"></a>
<a href="#run-locally"><img src="https://img.shields.io/badge/RUN_LOCALLY-11151D?style=for-the-badge&labelColor=11151D&color=394452" alt="Run locally"></a>
<a href="https://github.com/likhith-swe/ai-career-analysis-platform/issues/new"><img src="https://img.shields.io/badge/REPORT_AN_ISSUE-11151D?style=for-the-badge&labelColor=11151D&color=394452" alt="Report an issue"></a>

<br>

<img src="https://img.shields.io/badge/Next.js-16.4.6-11151D?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16.4.6">
<img src="https://img.shields.io/badge/React-19.2.6-11151D?style=flat-square&logo=react&logoColor=61DAFB" alt="React 19.2.6">
<img src="https://img.shields.io/badge/TypeScript-5.9.3-11151D?style=flat-square&logo=typescript&logoColor=3178C6" alt="TypeScript 5.9.3">
<img src="https://img.shields.io/badge/Three.js-0.187-11151D?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js 0.187">
<img src="https://img.shields.io/badge/PostgreSQL-Drizzle_ORM-11151D?style=flat-square&logo=postgresql&logoColor=699ECA" alt="PostgreSQL with Drizzle ORM">
<img src="https://img.shields.io/github/last-commit/likhith-swe/ai-career-analysis-platform?style=flat-square&color=FF5C35&labelColor=11151D&label=LAST%20COMMIT" alt="Last commit">

</div>

<br>

<table>
<tr>
<td width="25%" align="center"><strong>08</strong><br><sub>weighted ATS criteria</sub></td>
<td width="25%" align="center"><strong>27</strong><br><sub>skills in the match graph</sub></td>
<td width="25%" align="center"><strong>100</strong><br><sub>points, fully accounted for</sub></td>
<td width="25%" align="center"><strong>00</strong><br><sub>scores invented for missing evidence</sub></td>
</tr>
</table>

<div align="center">

**[The loop](#the-loop) · [Scan](#scan) · [Market](#market) · [Interview](#interview) · [Video](#video) · [Architecture](#architecture) · [Run locally](#run-locally) · [Security](#security-and-privacy)**

</div>

---

## The loop

> **Not another black-box career score.** ATS·LAB connects document analysis, live opportunity discovery, deliberate rehearsal, and saved progress in one evidence loop. Deterministic engines handle what can be measured locally; optional AI review is clearly labelled and bounded.

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#111923','primaryTextColor':'#F5F1E8','primaryBorderColor':'#FF5C35','lineColor':'#FF5C35','secondaryColor':'#1C2935','tertiaryColor':'#F5F1E8','fontFamily':'IBM Plex Mono, monospace'}}}%%
flowchart LR
    A["01 · INGEST<br/>PDF · DOCX · TXT + job post"] --> B["02 · MEASURE<br/>8 criteria · 100 points"]
    B --> C["03 · EXPLAIN<br/>quoted evidence + ranked fixes"]
    C --> D["04 · DISCOVER<br/>live fresher roles + fit"]
    D --> E["05 · REHEARSE<br/>mock answers + video signals"]
    E --> F["06 · ITERATE<br/>saved reports + learning links"]
    F -. "new evidence" .-> A
```

<table>
<tr>
<td width="33%" valign="top">

**Input is real**

Upload a resume and paste the posting actually being targeted. Extraction failures are reported instead of being replaced by demo content.

</td>
<td width="33%" valign="top">

**Judgement is inspectable**

Every ATS criterion returns its score, maximum, status, concise finding, up to three quoted evidence lines, and a specific correction.

</td>
<td width="33%" valign="top">

**The next move is connected**

Detected skills feed the profile, job ranking, role-specific questions, video rehearsal, saved history, and learning resources.

</td>
</tr>
</table>

<div align="center">
<img src="https://capsule-render.vercel.app/api?type=venom&color=0:0B1017,65:142433,100:522419&height=150&section=header&text=01%20%2F%20SCAN&fontSize=38&fontColor=FF6842&fontAlign=50&fontAlignY=43&desc=A%20deterministic%20rubric%20with%20nowhere%20to%20hide.&descSize=16&descAlign=50&descAlignY=72&animation=fadeIn" width="100%" alt="Chapter 01 — Scan: a deterministic rubric with nowhere to hide">
</div>

## Scan

**The engine reads structure and evidence—not adjectives, confidence claims, or keyword density alone.** PDF extraction uses `unpdf`, DOCX extraction uses `mammoth`, and plain text remains supported. The grader itself is deterministic TypeScript.

### The 100-point instrument

| Nº | Criterion | Pts | What the engine measures | Typical evidence of a problem |
|---:|---|---:|---|---|
| 01 | **Contactability** | 10 | Email, phone, full LinkedIn URL, and city/location | Missing routing fields in the document header |
| 02 | **Required sections** | 12 | Recognisable Experience, Education, Skills, and Summary headings | Decorative headings a parser cannot label |
| 03 | **Keyword match vs posting** | 25 | Canonical skills and high-signal posting terms found in the resume | Required terms absent from the candidate's evidence |
| 04 | **Parseability** | 15 | Pipe tables, multi-column spacing, emoji, overlong lines, and line density | Layout constructs that fracture field extraction |
| 05 | **Quantified impact** | 12 | Outcome bullets containing percentages, money, scale, time, counts, or multipliers | Claims of impact without a measured result |
| 06 | **Action-verb strength** | 10 | Outcome-led bullet openers, passive constructions, and duty labels | “Responsible for” instead of delivered work |
| 07 | **Length & density** | 8 | Word count, non-empty lines, useful bullets, and evidence density | Too little substance or too much unfocused material |
| 08 | **Filler & voice** | 8 | Tracked clichés, duty phrases, and first-person clutter | “Results-driven team player” surviving the final pass |
|  | **Total** | **100** | **Weighted sum of eight bounded criterion scores** | **Every point belongs to a visible rule** |

### Score semantics

```text
criterion.score = clamp(round(rawScore), 0, criterion.max)
overall.score   = Σ criterion.score                         // 0–100

PASS  when criterion.score / criterion.max >= 0.80
WARN  when criterion.score / criterion.max >= 0.45
FAIL  below 0.45
```

The target density band is **450–850 words with at least six useful bullets**. Keyword matching mirrors only what the posting asks for; the improvement engine explicitly warns against invisible text and keyword stuffing. Ranked fixes are sorted by recoverable points, with before/after scaffolding where a truthful metric still needs to be supplied by the user.

<details>
<summary><strong>What a scan returns</strong></summary>
<br>

- Overall score and rubric revision: `ATS-LAB deterministic rubric rev 3.0`.
- Eight criterion results with bounded scores and `pass / warn / fail` states.
- Document statistics: words, bullets, lines, quantified bullets, strong-verb bullets, and detected sections.
- Matched resume skills, extracted job skills, and missing posting skills.
- Contact-field detection and parseability findings.
- Prioritised improvements with possible point gains and relevant learning links.
- A persisted report connected to the candidate, target role, original file name, and timestamp.

</details>

<div align="center">
<img src="https://capsule-render.vercel.app/api?type=cylinder&color=0:080D13,55:10202C,100:173E42&height=145&section=header&text=02%20%2F%20MARKET&fontSize=36&fontColor=69E0CF&fontAlign=50&fontAlignY=43&desc=Live%20roles%2C%20ranked%20against%20what%20you%20can%20actually%20show.&descSize=15&descAlign=50&descAlignY=73&animation=fadeIn" width="96%" alt="Chapter 02 — Market: live roles ranked against demonstrated skills">
</div>

## Market

**Live opportunity discovery with a visible fit model.** The market reader requests public Unstop jobs and internships, normalises inconsistent listing data, removes senior/experienced roles, and ranks what remains against the candidate's saved skill profile.

| Layer | Real behavior |
|---|---|
| **Source** | Public Unstop opportunity search for both jobs and internships; requests have a 12-second timeout |
| **Fresher filter** | Internships pass through; jobs with more than one year minimum experience or senior-title markers are removed |
| **Normalisation** | HTML stripping, skill canonicalisation, de-duplication, location assembly, deadline retention, and annualised salary labels |
| **Skill graph** | 27 canonical skills with aliases, neighbouring skills, and authored learning resources |
| **Fit output** | Percentage fit, covered requirements, missing requirements, compensation, location, deadline, and source link |
| **Persistence** | Saved roles are unique per owner and role, and survive across sessions |

```text
requiredCoverage = coveredRequiredSkills / allRequiredSkills

fit = min(100, round(
  requiredCoverage × 85
  + min(10, bonusSkillCount × 5)
  + min(5, adjacentSkillCount × 2.5)
))
```

**Why this matters:** required evidence dominates the score. Bonus and adjacent skills can add useful context, but they cannot overwhelm missing core requirements. If a listing has no usable requirements, fit is left unreported rather than fabricated.

<div align="center">
<img src="https://capsule-render.vercel.app/api?type=slice&color=0:10151D,60:202637,100:35244D&height=140&section=header&text=03%20%2F%20INTERVIEW&fontSize=34&fontColor=C5A0FF&fontAlign=50&fontAlignY=43&desc=Rehearsal%20that%20grades%20the%20answer%2C%20not%20the%20performance%20theatre.&descSize=14&descAlign=50&descAlignY=73&animation=fadeIn" width="92%" alt="Chapter 03 — Interview: rehearsal that grades answer evidence">
</div>

## Interview

**A role-specific mock interview is generated from the target role and the candidate's skill profile.** Sessions support foundation, intermediate, and advanced difficulty with three to eight questions; the default set is five.

<table>
<tr>
<td width="33%" valign="top">

**Technical defence**

Targeted prompts exist for Python, SQL, React, Machine Learning, AWS, Product Management, and Communication, backed by generic design and testing prompts.

</td>
<td width="33%" valign="top">

**Behavioral evidence**

Ambiguity, missed outcomes, disagreements, deadlines, and critical feedback become structured stories with probes for ownership, trade-offs, and results.

</td>
<td width="33%" valign="top">

**Situational judgement**

Preparation planning, recovery after a failed approach, and unsupported stakeholder demands test communication without rewarding fabrication.

</td>
</tr>
</table>

### Answer scoring signals

| Signal | What it rewards or reveals |
|---|---|
| **Keyword coverage** | Whether the answer addresses the question's core concepts |
| **STAR arc** | Situation/context, task/challenge, personal action, and verified result |
| **Numeric evidence** | Concrete values that make scale and outcomes inspectable |
| **Ownership** | First-person actions that distinguish the candidate's contribution |
| **Depth & concision** | Enough substance to assess, with feedback for short or overlong responses |
| **Filler count** | Tracked written fillers that may obscure the answer |
| **Response time** | Saved per answer for like-for-like rehearsal context |

The resulting report includes average readiness, per-answer feedback, strengths, priorities, total words, numeric evidence points, and average STAR signals. It is explicitly **deterministic text analysis, not a hiring prediction**. Advanced mode adds trade-off and failure-mode probes; foundation mode adds a context → action → result scaffold.

<div align="center">
<img src="https://capsule-render.vercel.app/api?type=venom&color=0:0A0F16,55:15262A,100:17473C&height=145&section=header&text=04%20%2F%20VIDEO&fontSize=36&fontColor=72E4B1&fontAlign=50&fontAlignY=43&desc=Local%20signals%20first.%20Full-video%20AI%20review%20only%20when%20configured.&descSize=15&descAlign=50&descAlignY=73&animation=fadeIn" width="96%" alt="Chapter 04 — Video: local signals first with optional full-video AI review">
</div>

## Video

**A Meet-style live interview room with AI voice, live speech captions, and two honestly separated review paths.** The interviewer asks five role-tailored questions aloud (`Meera Iyer` or `Arjun Rao` via Gemini TTS, optional ElevenLabs, or browser speech), while browser measurements and speech-recognition captions run locally; when Gemini is configured, the entire recording is reviewed with per-question scores and a verbatim transcript.

| Local signal path | Optional Gemini path |
|---|---|
| Duration and sampled-frame metadata | Resumable upload of the actual video to Google Gemini |
| Average dBFS and active-audio ratio | Processing-state polling and transient-demand retries |
| Low-audio pause count and longest pause | Structured JSON constrained by a response schema |
| Average luminance and frame-change signals | Per-question reviews (`questionReviews`) + full transcript |
| Transcript word count and estimated words per minute | Answer relevance, structure, specificity, clarity, and role readiness |
| Filler density, STAR markers, and numeric evidence | Strengths, flaws, timestamped moments, and specific actions |

### Boundaries are part of the feature

- **No transcript + no completed AI review = no invented readiness number.** Technical media signals can still be reported.
- Audio activity is **not speech recognition**; a low-energy interval may be silence, music, or another non-speech sound.
- Luminance and frame change describe recording quality—not confidence, emotion, honesty, eye contact, personality, health, or body language.
- Transcript-based WPM assumes the supplied transcript covers the full media duration.
- AI coaching observations are probabilistic and should be checked against the recording.
- With Gemini enabled, video bytes are transmitted to Google for review; ATS·LAB stores the report and measurements, not the video bytes.
- Without a Gemini key, the `local-signals` report remains available and its limitations are shown.

<div align="center">
<img src="https://capsule-render.vercel.app/api?type=cylinder&color=0:090D13,50:17222D,100:3C2817&height=150&section=header&text=05%20%2F%20ARCHITECTURE&fontSize=34&fontColor=FFBE67&fontAlign=50&fontAlignY=43&desc=One%20typed%20system%20from%20interface%20to%20evidence%20store.&descSize=15&descAlign=50&descAlignY=73&animation=fadeIn" width="100%" alt="Chapter 05 — Architecture: one typed system from interface to evidence store">
</div>

## Architecture

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#111923','primaryTextColor':'#F5F1E8','primaryBorderColor':'#FF8A65','lineColor':'#89A4B8','secondaryColor':'#172B2B','tertiaryColor':'#F5F1E8','fontFamily':'IBM Plex Mono, monospace'}}}%%
flowchart TB
    subgraph CLIENT["BROWSER · REACT 19"]
        UI["ATS workspace<br/>Market · History · Settings"]
        MOTION["Three.js hero field<br/>Anime.js motion scenes"]
        MEDIA["Media recorder + Web Audio<br/>frame sampling + transcript input"]
    end

    subgraph SERVER["NEXT.JS 16 · APP ROUTER"]
        PAGES["Server pages + route handlers"]
        ATS["Deterministic ATS engine"]
        MOCK["Question builder + answer grader"]
        LOCAL["Local video signal report"]
        AUTH["Better Auth + OTP + Password + CAPTCHA<br/>server-enforced auth & admin gates"]
    end

    subgraph DATA["POSTGRESQL · DRIZZLE"]
        DB[(Users · sessions · profiles<br/>scans · market cache · saved roles<br/>mock sessions · video reports<br/>login events · delivery audits)]
    end

    subgraph EXTERNAL["EXPLICIT EXTERNAL SERVICES"]
        UNSTOP["Unstop public opportunities"]
        GEMINI["Gemini 2.5 Flash<br/>optional full-video review"]
        MAIL["Resend or Brevo SMTP<br/>OTP + professor reports"]
    end

    UI --> PAGES
    MOTION --> UI
    MEDIA --> LOCAL
    PAGES --> ATS
    PAGES --> MOCK
    PAGES --> AUTH
    ATS --> DB
    MOCK --> DB
    LOCAL --> DB
    AUTH --> DB
    PAGES --> UNSTOP
    UNSTOP --> DB
    MEDIA -. "only when enabled" .-> GEMINI
    GEMINI --> DB
    AUTH --> MAIL
    PAGES --> MAIL
```

### Project map

```text
ai-career-analysis-platform/
├── src/
│   ├── app/
│   │   ├── admin/             # server-protected telemetry portal + /admin/login
│   │   ├── api/               # auth, password, scans, market, interviews, video, reports
│   │   ├── checker/           # resume + job-post workspace
│   │   ├── history/           # persisted assessment history
│   │   ├── interview/         # mock interview workspace
│   │   ├── market/            # live roles and fit ranking
│   │   ├── settings/          # password & AI connector settings
│   │   ├── signin/ · signup/  # Email OTP + Password authentication flows
│   │   ├── video/             # Meet-style live AI video interview room
│   │   └── page.tsx           # product method and rubric
│   ├── components/
│   │   └── analyzer/          # Lobby, LiveRoom, AnalyzingScreen, ReportView, useCameraMic
│   ├── db/                    # connection, auth schema, domain schema
│   └── lib/                   # deterministic engines and provider adapters
├── public/                    # favicon.svg, logo.svg, interviewer portraits, manifest
├── drizzle.config.ts
└── package.json
```

### Interface and motion system

- **Three.js** powers the landing-page hero field.
- **Anime.js** drives choreographed interface motion and section reveals.
- **Archivo Variable + IBM Plex Mono** create the editorial/data-visual contrast.
- **Tailwind CSS 4** and dedicated global styles support the responsive visual system.
- Product workspaces remain usable independently of the decorative hero scene; the README's own motion is image-based because GitHub does not execute README JavaScript.

### Persistence model

| Data | Stored state |
|---|---|
| **Profiles** | Owner, optional user link, target role, canonical skills, updated timestamp |
| **Scans** | Resume/job text, file name, target role, score, full JSON report, matched skills |
| **Market** | Normalised role payloads, fetch timestamps, cache metadata, saved roles |
| **Mock sessions** | Difficulty, status, questions, answers, report, created/updated timestamps |
| **Video analyses** | Provider, media metadata, measurements, transcript, full report; no video bytes |
| **Auth & operations** | Users, accounts, sessions, verification, login events, OTP audit logs |
| **Report deliveries** | Report type/id, student and recipient details, score, delivery status/error |

<div align="center">
<img src="https://capsule-render.vercel.app/api?type=rect&color=0:0A0F15,100:26333D&height=135&section=header&text=06%20%2F%20RUN%20LOCALLY&fontSize=34&fontColor=F5F1E8&fontAlign=50&fontAlignY=44&desc=From%20clone%20to%20a%20real%20PostgreSQL-backed%20workspace.&descSize=15&descAlign=50&descAlignY=74&animation=fadeIn&stroke=FF5C35&strokeWidth=1" width="96%" alt="Chapter 06 — Run locally: from clone to PostgreSQL-backed workspace">
</div>

## Run locally

### Prerequisites

- **Node.js 20.9+** and npm
- A running **PostgreSQL** instance
- An email provider for the complete verified sign-up/sign-in flow
- Optional: Gemini for full-video AI review, OAuth credentials, Turnstile, and report recipients

### 1 · Clone and install

```bash
git clone https://github.com/likhith-swe/ai-career-analysis-platform.git
cd ai-career-analysis-platform
npm ci
```

### 2 · Configure the environment

Create **`.env.local`** in the repository root. Start with the local database and authentication settings:

```dotenv
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db
BETTER_AUTH_URL=http://localhost:3000
BETTER_AUTH_SECRET=replace-with-a-long-random-secret

# Defaults to alliance.edu.in on the hosted product.
# Use * only when you intentionally want to allow every email domain.
ALLOWED_EMAIL_DOMAINS=*
```

Generate a real local secret instead of using the placeholder:

```bash
openssl rand -base64 32
```

Configure **one** email delivery path for OTP verification:

```dotenv
# Option A — Resend
RESEND_API_KEY=re_your_key
RESEND_FROM=ATS Lab <onboarding@resend.dev>

# Option B — SMTP (use instead of Resend)
SMTP_USER=you@example.com
SMTP_PASS=your-app-password
# SMTP_HOST=smtp.gmail.com
# SMTP_PORT=465
# SMTP_FROM=ATS Lab <you@example.com>
```

### 3 · Create and migrate the database

```bash
createdb app_db
npx drizzle-kit push
```

If `createdb` is unavailable, create `app_db` with your PostgreSQL client, then run `npx drizzle-kit push`.

### 4 · Start the workspace

```bash
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)**.

### Production checks

```bash
npm run typecheck
npm run lint
npm run build
npm run start
```

### Environment reference

| Variable | Required? | Purpose / fallback |
|---|---|---|
| `DATABASE_URL` | Production | PostgreSQL connection; local code fallback is `postgresql://postgres:postgres@127.0.0.1:5432/app_db` |
| `BETTER_AUTH_SECRET` | **Yes** | Auth security and the local HMAC CAPTCHA fallback; never commit it |
| `BETTER_AUTH_URL` | Recommended | Canonical auth base URL; use `http://localhost:3000` locally |
| `ALLOWED_EMAIL_DOMAINS` | No | Comma-separated domain allowlist; defaults to `alliance.edu.in`; subdomains are accepted; `*` opens registration |
| `RESEND_API_KEY` | Email option A | Enables Resend OTP and report delivery; takes precedence over SMTP |
| `RESEND_FROM` | No | Verified Resend sender; defaults to `ATS Lab <onboarding@resend.dev>` |
| `SMTP_USER`, `SMTP_PASS` | Email option B | Enables Nodemailer delivery; Outlook/Office 365 and Gmail/custom SMTP are supported |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` | No | SMTP overrides; host/port defaults depend on sender type |
| `GEMINI_API_KEY` or `GOOGLE_API_KEY` | No | Enables full-video AI review; without it, local-signal reports remain available |
| `GEMINI_MODEL` | No | Defaults to `gemini-2.5-flash` |
| `PROFESSOR_REPORT_EMAIL` | No | Comma-separated report recipients; missing recipients produce a `skipped` audit record |
| `ADMIN_EMAILS` | Admin only | Comma-separated admin allowlist |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | No | Configured together to replace the local math challenge with Cloudflare Turnstile |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | No | Optional Google OAuth pair |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | No | Optional GitHub OAuth pair |
| `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` | No | Optional LinkedIn OAuth pair |
| `VERCEL_CLIENT_ID`, `VERCEL_CLIENT_SECRET` | No | Optional Vercel OAuth pair |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | No | Optional Discord OAuth pair |

> **Local sign-up note:** email verification is required. Without Resend or SMTP credentials, the app correctly reports that OTP delivery is unconfigured; it does not pretend that an email was sent.

<div align="center">
<img src="https://capsule-render.vercel.app/api?type=slice&color=0:0B1017,55:1B232C,100:40201C&height=145&section=header&text=07%20%2F%20TRUST&fontSize=36&fontColor=FF8063&fontAlign=50&fontAlignY=43&desc=Security%2C%20privacy%2C%20and%20the%20limits%20of%20a%20score.&descSize=15&descAlign=50&descAlignY=73&animation=fadeIn" width="92%" alt="Chapter 07 — Trust: security, privacy, and the limits of a score">
</div>

## Security and privacy

<table>
<tr>
<td width="50%" valign="top">

### Identity controls

- Better Auth sessions with a 30-day expiry and cookie cache
- Required email verification with six-digit OTPs, plus Password login for registered accounts
- OTPs expire after five minutes, allow five attempts, and are stored hashed
- College-domain restriction enabled by default for `alliance.edu.in` and subdomains
- Signed ten-minute math CAPTCHA locally; optional Cloudflare Turnstile
- All workspaces and API endpoints require an authenticated session
- Server-enforced `/admin` gate and dedicated `/admin/login` portal controlled by an admin allowlist

</td>
<td width="50%" valign="top">

### Data controls

- User-scoped records (`userId` and `ownerKey`) isolate each student's scans, mocks, and video reports
- Real OTP verification status tracked via `email_otp_logs` (no fabricated verification flags)
- User-linked records cascade on account deletion where defined
- Secrets are server-side and provider configuration exposes status, not values
- TLS verification uses Node's Mozilla root CAs for remote PostgreSQL
- OTP and professor-report delivery outcomes are audited
- Video reports store analysis, metrics, and transcripts—not uploaded video bytes

</td>
</tr>
</table>

### Responsible interpretation

**ATS·LAB is a rehearsal and evidence instrument, not an autonomous hiring system.** Resume and mock-interview scores are deterministic heuristics; Gemini reviews are probabilistic coaching judgements. None should be treated as a statement about a person's character, potential, identity, emotion, health, or employability. Verify claims against the source resume, answer, or recording.

## Contributing

Contributions should make the evidence loop more inspectable—not merely make scores larger or animations louder.

1. Fork the repository and create a focused branch.
2. Install with `npm ci` and reproduce the behavior against a real local database.
3. Keep deterministic rules separate from optional provider adapters.
4. Return explicit empty/error states; never substitute sample output for failed extraction or API calls.
5. Preserve evidence quotes, score bounds, owner isolation, and provider/limitation labels.
6. Test both the configured-provider path and the no-provider fallback.
7. Run `npm run typecheck`, `npm run lint`, and `npm run build` before opening a pull request.
8. Describe the rule or user workflow changed, the evidence used to test it, and any new environment variable.

**High-value contribution areas:** additional resume fixtures, parser edge cases, accessibility checks, market-source resilience, interview rubric tests, migration documentation, and clearer evidence visualisation.

<details>
<summary><strong>GitHub rendering notes</strong></summary>
<br>

This document intentionally uses only GitHub-supported Markdown, HTML, Mermaid, badges, and externally rendered SVG images. The depth sequence unfolds through full-bleed and narrowing chapter art as the document is scrolled; the banners and typing line are time-based image animations, not JavaScript scroll listeners. GitHub sanitises scripts and custom page CSS from pasted README content. All headings, formulas, tables, setup instructions, and diagrams remain useful without motion.

</details>

<br>

<div align="center">

<img src="https://skillicons.dev/icons?i=nextjs,react,ts,tailwind,threejs,postgres,vercel&theme=dark" alt="Next.js, React, TypeScript, Tailwind CSS, Three.js, PostgreSQL, and Vercel">

### Build evidence. Rehearse deliberately. Apply with direction.

<a href="https://github.com/likhith-swe/ai-career-analysis-platform/issues">Issues</a> ·
<a href="https://github.com/likhith-swe/ai-career-analysis-platform/pulls">Pull requests</a> ·
<a href="https://ats.nexvra.in">Live application</a> ·
<a href="https://ats.nexvra.in/admin/login">Admin login</a> ·
<a href="#atslab">Back to top</a>

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:3A1B15,45:111B27,100:070A0F&height=150&section=footer&text=ATS%C2%B7LAB&fontSize=28&fontColor=F5F1E8&fontAlign=50&fontAlignY=48&desc=Evidence%20in.%20Direction%20out.&descSize=14&descAlign=50&descAlignY=70&animation=twinkling" width="100%" alt="ATS LAB — Evidence in. Direction out.">

</div>
