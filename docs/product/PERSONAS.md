# LifeLink — User Personas

> **Document Status:** Draft v0.1  
> **Last Updated:** 2026-12-15  
> **Source:** PRD Section 3, User Research (simulated)  

---

## 1. Primary Personas

### 1.1 Dispatcher — "Alex Rivera"

```
┌─────────────────────────────────────────────────────────────┐
│  ALEX RIVERA          │  Age: 34  │  Experience: 8 years   │
│  Senior Dispatcher    │  Shift: 12h rotating (days/nights) │
│  Metro Emergency Comm │  Cert: EMD, EFD, EPD               │
└─────────────────────────────────────────────────────────────┘
```

**Background**
- 8 years at Metro Emergency Communications Center
- Handles 150-200 calls/shift during peak
- Trained on legacy CAD (Computer-Aided Dispatch) — green screens, radio, paper logs
- Frustrated by: "I have 6 screens and none of them talk to each other"

**Goals**
- Make the right dispatch decision in <30 seconds
- Never send an ambulance to a full ED
- Keep track of all units without mental juggling
- Go home without "what if" anxiety

**Pain Points**
- Radio traffic overlaps — misses critical updates
- Hospital status = phone call + hope
- No visibility on ambulance capabilities (BLS vs ALS)
- Duplicate calls waste precious seconds
- Legacy system crashes during surge events

**Behaviors**
- Keyboard-first — knows every shortcut
- Speaks in codes: "10-4, Medic 7 enroute, Code 3"
- Mental map of city — knows shortcuts, traffic patterns
- Trusts gut over computer ("Algorithm doesn't know about the construction on Main")

**Needs from LifeLink**
- Single pane of glass: requests, units, hospitals
- AI recommendation she can trust *and* override
- Real-time hospital bed counts (not 20-min-old phone data)
- Duplicate detection — "Hey, this looks like the call from 2 min ago"
- Keyboard shortcuts for everything

**Quote**
> *"Show me the whole chess board. I'll make the move."*

---

### 1.2 EMT/Paramedic — "Marcus Chen"

```
┌─────────────────────────────────────────────────────────────┐
│  MARCUS CHEN          │  Age: 29  │  Experience: 5 years   │
│  Paramedic (ALS)      │  Unit: Medic 12  │  Station 3      │
│  Cert: NRP, PHTLS, ACLS                                    │
└─────────────────────────────────────────────────────────────┘
```

**Background**
- 5 years on the box, last 2 as lead paramedic
- Runs 300+ calls/year — cardiac, trauma, pediatrics
- Uses tablet for ePCR (electronic Patient Care Report)
- Phone GPS for navigation (Waze/Google Maps)

**Goals**
- Get to scene fast, get to right hospital faster
- Know patient details before arrival
- Seamless handoff — "Here's what I found, here's what I did"
- Minimize paperwork after call

**Pain Points**
- Dispatch gives address only — no patient history, no hospital heads-up
- Navigation apps don't know ambulance routing (height, weight, lights/siren)
- Hospital diversion discovered on arrival — "Why didn't anyone tell me?"
- ePCR sync fails — double entry later
- Gloves + touchscreen = frustration

**Behaviors**
- Muscle memory for equipment, procedures
- Voice commands preferred over typing
- Scans scene visually — "Patient on floor, bystander doing CPR"
- Communicates in SBAR: Situation, Background, Assessment, Recommendation

**Needs from LifeLink**
- Assignment alert with: address, patient info, hospital destination, ETA
- Navigation that knows ambulance constraints
- One-tap status buttons (huge, gloved-hand friendly)
- Hospital readiness *before* arrival
- Offline mode — tunnels, dead zones happen

**Quote**
> *"Don't make me think. Tell me where, who, and what's waiting."*

---

### 1.3 Hospital Charge Nurse — "Priya Sharma"

```
┌─────────────────────────────────────────────────────────────┐
│  PRIYA SHARMA         │  Age: 41  │  Experience: 15 years  │
│  ED Charge Nurse      │  Level 1 Trauma Center              │
│  Cert: CEN, TNCC, ENPC                                     │
└─────────────────────────────────────────────────────────────┘
```

**Background**
- 15 years ED, last 5 as charge nurse
- Manages 40-bed ED + 12-bed trauma bay + 8-bed fast track
- Controls bed assignments, staffing, diversion decisions
- Uses Epic/ Cerner — but EMS info comes by phone/radio

**Goals**
- Right bed, right team, right time for every incoming patient
- Never divert when we have capacity
- Staff appropriately for incoming acuity
- Close the loop — know outcomes for QA

**Pain Points**
- "Medic 7, 5 min out, chest pain" — that's it. No vitals, no history, no meds
- Bed board updated manually — whiteboard + sticky notes
- Diversion decision based on gut + whiteboard, not data
- No feedback loop — never knows if patient lived/died/admitted

**Behaviors**
- Constantly scanning: monitor board, radio, phone, hallway
- Delegates: "Respiratory, set up Room 3. Pharmacy, prep thrombolytic."
- Makes diversion call with medical director — high stakes
- Documents everything for Joint Commission

**Needs from LifeLink**
- Incoming list: ETA, acuity, chief complaint, vitals, special needs (airway, trauma, STEMI)
- One-click bed updates (+1/-1 per zone)
- Divert/Ready/Standby button that broadcasts instantly
- Historical data: "Last 10 STEMIs — door-to-balloon times"
- Post-handoff summary auto-generated

**Quote**
> *"Give me the picture before they roll through the doors."*

---

### 1.4 Patient/Caller — "Maria Gonzalez"

```
┌─────────────────────────────────────────────────────────────┐
│  MARIA GONZALEZ       │  Age: 67  │  Condition: CHF, DM2   │
│  Lives alone          │  Tech: Smartphone (comfortable)     │
│  Emergency: SOB, chest pressure                              │
└─────────────────────────────────────────────────────────────┘
```

**Background**
- 67, manages heart failure + diabetes
- Lives alone, daughter 20 min away
- Has smartphone, uses WhatsApp, video calls grandkids
- Has called 911 twice before — both times "felt like forever"

**Goals**
- Get help fast
- Know when help is coming
- Feel heard and reassured
- Not have to repeat story 5 times

**Pain Points**
- "Stay on the line" — but panic makes it hard to talk
- No idea when ambulance coming — "Are they lost?"
- Repeats meds/allergies to dispatcher, EMT, nurse, doctor
- Fear of being alone in emergency

**Behaviors**
- Calls 911, tries to answer questions
- Watches door/window for lights
- Texts daughter: "Called 911"
- Would use app if simple enough

**Needs from LifeLink**
- Big button: "I NEED HELP NOW"
- GPS auto-fill (don't make me type address)
- Simple questions: "Chest pain?" "Trouble breathing?" → sets priority
- Live map: "Ambulance 3 min away"
- SMS updates sent to daughter automatically

**Quote**
> *"Just tell me they're coming. And tell my daughter."*

---

## 2. Secondary Personas

### 2.1 System Administrator — "David Park"
- Configures hospitals, ambulances, users
- Monitors system health, logs, performance
- Needs: Audit logs, config UI, alerting, backup/restore

### 2.2 EMS Medical Director — "Dr. Rachel Kim"
- Defines protocols, triage algorithms, dispatch rules
- Reviews overrides, quality metrics
- Needs: Analytics dashboard, protocol editor, outcome tracking

### 2.3 City Planner — "James Okafor"
- Analyzes response times, coverage gaps, demand patterns
- Plans station locations, resource allocation
- Needs: Historical analytics, heatmaps, predictive modeling

---

## 3. Persona Journey Maps

### 3.1 Dispatcher Journey (Critical Path)

| Stage | Current State | LifeLink State | Improvement |
|-------|---------------|----------------|-------------|
| **Call Received** | Answer phone, type in CAD | Web form auto-populates or API from 911 | -30s |
| **Triage** | Manual questions, paper cards | AI-suggested priority from answers | -15s |
| **Resource Check** | Radio "Any units?" + mental map | Live map: all units, status, capabilities | -45s |
| **Hospital Check** | Phone call to charge nurse | Dashboard: real-time beds by type | -60s |
| **Decision** | Gut + experience | AI recommendation + override | Better outcome |
| **Dispatch** | Radio + CAD entry | One-click → auto-notify all | -20s |
| **Track** | Radio updates | Live WebSocket updates | Continuous |

**Total Time Saved: ~2-3 minutes per critical dispatch**

### 3.2 EMT Journey

| Stage | Current State | LifeLink State |
|-------|---------------|----------------|
| **Alert** | Radio + MDT text | Push + sound + full details |
| **Navigate** | Phone GPS | Ambulance-aware routing |
| **Scene** | Paper/run sheet | Digital vitals + notes |
| **Transport** | Radio to hospital | Auto-notify + ETA |
| **Handoff** | Verbal + paper | Structured digital summary |
| **Document** | ePCR later | Auto-populated from journey |

### 3.3 Hospital Journey

| Stage | Current State | LifeLink State |
|-------|---------------|----------------|
| **Pre-Alert** | Phone call (often missed) | Auto dashboard alert + sound |
| **Prepare** | Guesswork | Patient details + ETA countdown |
| **Bed Assign** | Whiteboard | Click bed → assigned |
| **Receive** | Verbal report | Digital summary on screen |
| **Track** | Manual log | Auto timestamps |
| **Analyze** | Monthly chart review | Real-time dashboard |

---

## 4. Accessibility Considerations

| Persona | Accessibility Need | Implementation |
|---------|-------------------|----------------|
| Dispatcher | High contrast, keyboard-only | WCAG AA, full keyboard nav, shortcuts |
| EMT | Large touch targets, voice, offline | 48px+ buttons, Web Speech API, Service Worker |
| Hospital | Screen reader, color-blind safe | Semantic HTML, patterns + colors |
| Patient | Simple language, large text, voice input | Plain language, scalable UI, Web Speech API |

---

## 5. Persona Validation (Simulated Research)

> **Note:** For Product-a-thon, personas are based on industry research and expert interviews (simulated). Post-event, validate with:
> - Ride-alongs with EMS
> - Dispatcher shadowing
> - Hospital ED observation
> - Patient/caller surveys

### Simulated Interview Insights
| Insight | Source | Impact on Design |
|---------|--------|------------------|
| "Radio is sacred — don't replace it" | Dispatchers | Radio integration API, not replacement |
| "Gloves + touchscreen = nightmare" | EMTs | Physical buttons on hardware; huge touch targets |
| "We divert based on feeling" | Charge Nurses | Data-driven divert with override |
| "I panic — make it stupid simple" | Patients | 3-step max, voice input, auto-GPS |

---

*Personas drive design decisions. Reference by ID (US-DISP-01, etc.) in stories and acceptance criteria.*