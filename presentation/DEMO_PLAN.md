# LifeLink — Product-a-thon Demo Plan

> **Document Status:** Draft v0.1  
> **Last Updated:** 2026-12-15  
> **Event:** Product-a-thon — 1 January 2027  
> **Author:** Product Manager + Technical Lead  
> **Reviewers:** All stakeholders  
> **Approval:** Required before Phase 17  

---

## 1. Demo Objectives

| Objective | Success Metric |
|-----------|----------------|
| **Show end-to-end flow** | Citizen request → Dispatch → Transport → Handoff in <3 minutes |
| **Demonstrate AI value** | Dispatcher accepts AI recommendation; shows reasoning |
| **Prove real-time coordination** | All 4 dashboards update simultaneously via WebSocket |
| **Highlight differentiation** | Hospital capacity matching, predictive elements, citizen visibility |
| **Address safety** | Clear disclaimers; manual override demonstrated |

---

## 2. Demo Script (3-Minute Flow)

### 2.1 Narrative Arc
> *"Meet Maria. She's 67, lives alone, managing heart failure. Today she's having chest pain. Let's see how LifeLink gets her the right care, at the right hospital, in the right time."*

### 2.2 Scene Breakdown

| Time | Scene | Screen | Action | Key Message |
|------|-------|--------|--------|-------------|
| **0:00-0:15** | **The Emergency** | Citizen Mobile | Maria opens `/emergency`, GPS auto-fills, answers 3 questions → "Critical" priority → submits | *60-second request, no dispatcher needed to start* |
| **0:15-0:45** | **Dispatch Center** | Dispatcher Dashboard | Request appears in queue (red, top). AI recommends Medic-12 (ALS) → Metro General (Level 1, cath lab open). Dispatcher accepts with one click. | *AI considers: capability, hospital specialty, capacity, traffic* |
| **0:45-1:15** | **EMT Response** | EMT Mobile (tablet) | Medic-12 gets full-screen alert with patient details, hospital destination. One-tap acknowledge. Status: En Route → On Scene → Transporting. | *EMT knows patient before arrival; hospital auto-notified* |
| **1:15-1:45** | **Hospital Prep** | Hospital Dashboard | Charge nurse sees incoming: "67F, chest pain, ETA 4 min, ALS". Trauma bay 1 shows green. Clicks "Ready". | *Hospital prepares before patient arrives* |
| **1:45-2:15** | **Live Tracking** | Citizen Tracking + Dispatcher Map | Maria sees ambulance on map, ETA countdown. Dispatcher sees live position on map. | *Transparency for all stakeholders* |
| **2:15-2:45** | **Handoff** | Hospital + EMT | EMT arrives, taps "At Hospital". Nurse taps "Patient Received". Door-to-door time captured. | *Structured handoff, quality metrics automatic* |
| **2:45-3:00** | **Close & Impact** | Dispatcher Analytics | Request closed. Dashboard shows: Response 6:23, Door-to-balloon 42 min (simulated). "This is LifeLink." | *Measurable outcomes, continuous improvement* |

---

## 3. Demo Environment

### 3.1 Technical Setup
| Component | Specification |
|-----------|---------------|
| **Hardware** | Laptop (presenter) + 2nd monitor (dispatcher view) + Tablet (EMT) + Phone (citizen) |
| **Network** | Local Docker Compose + ngrok tunnel for public URLs |
| **Backup** | Pre-recorded 4K video (OBS) + screenshots |
| **Data** | Pre-seeded "Urban Rush Hour" scenario (deterministic) |
| **Displays** | Projector (main) + confidence monitor |

### 3.2 URLs (ngrok tunnels)
| Role | Local | Public (ngrok) |
|------|-------|----------------|
| **Citizen Request** | `http://localhost:3000/emergency` | `https://lifelink-demo.ngrok.io/emergency` |
| **Citizen Tracking** | `http://localhost:3000/track/{id}` | `https://lifelink-demo.ngrok.io/track/{id}` |
| **Dispatcher** | `http://localhost:3000/dispatch` | `https://lifelink-demo.ngrok.io/dispatch` |
| **EMT** | `http://localhost:3000/emt` | `https://lifelink-demo.ngrok.io/emt` |
| **Hospital** | `http://localhost:3000/hospital` | `https://lifelink-demo.ngrok.io/hospital` |
| **API Docs** | `http://localhost:8000/docs` | `https://api-lifelink-demo.ngrok.io/docs` |

### 3.3 Demo Accounts (Pre-seeded)
| Role | Email | Password | Notes |
|------|-------|----------|-------|
| **Dispatcher** | `alex@metro911.demo` | `DemoPass123!` | Full access |
| **EMT (Medic-12)** | `marcus@medic12.demo` | `DemoPass123!` | Assigned to Medic-12 |
| **Hospital (Metro General)** | `priya@metrogen.demo` | `DemoPass123!` | Charge nurse |
| **Admin** | `admin@lifelink.demo` | `DemoPass123!` | System config |

---

## 4. Demo Scenarios (Pre-seeded Data)

### 4.1 Primary: "Urban Cardiac" (3-min flow)
- **Request:** 67F, chest pain, SOB, CHF history
- **Location:** Downtown (high traffic)
- **AI Recommendation:** Medic-12 (ALS, 2 min) → Metro General (Level 1, cath lab, 4 min)
- **Outcome:** Door-to-balloon 42 min (simulated)

### 4.2 Backup: "Pediatric Trauma" (2-min flow)
- **Request:** 7M, fall from height, possible femur fracture
- **Location:** Suburban park
- **AI Recommendation:** Medic-7 (ALS + PEDS) → Children's Hospital (Level 1 Peds, PICU open)
- **Shows:** Capability matching (NEONATAL/PEDS), hospital specialty routing

### 4.3 Edge Case: "Hospital Divert" (1-min)
- **Trigger:** During cardiac demo, hospital clicks "Divert"
- **Shows:** Real-time re-optimization → Medic-12 rerouted to City Medical
- **Message:** *"System adapts when hospitals divert — no manual phone calls"*

### 4.4 Edge Case: "Dispatcher Override" (1-min)
- **Trigger:** Dispatcher rejects AI, picks closer BLS unit
- **Shows:** Override reason captured → "Local knowledge: construction on Main"
- **Message:** *"AI recommends, human decides — every override teaches the system"*

---

## 5. Demo Roles & Rehearsal

### 5.1 Role Assignments (Solo Presenter)
| Role | Device | Presenter Action |
|------|--------|------------------|
| **Narrator/Dispatcher** | Laptop (main) | Drives dispatcher dashboard, narrates |
| **Citizen** | Phone | Pre-opened tracking URL, shows at 2:15 |
| **EMT** | Tablet | Pre-logged in, shows at 0:45 |
| **Hospital** | 2nd Monitor | Pre-logged in, visible throughout |

### 5.2 Rehearsal Schedule
| Session | Date | Focus | Duration |
|---------|------|-------|----------|
| **Technical Walkthrough** | T-14 days | All flows work, no bugs | 2 hours |
| **Timed Run #1** | T-10 days | Hit 3:00 ± 15s | 1 hour |
| **Timed Run #2** | T-7 days | Smooth transitions | 1 hour |
| **Edge Cases** | T-5 days | Divert, override, offline | 1 hour |
| **Full Dress Rehearsal** | T-2 days | With backup video ready | 2 hours |
| **Final Polish** | T-1 day | Lighting, audio, backup | 1 hour |

### 5.3 Rehearsal Checklist
- [ ] All 4 dashboards load in <3s
- [ ] WebSocket connects on all devices
- [ ] No console errors
- [ ] Demo data resets cleanly between runs
- [ ] ngrok tunnels stable for 30 min
- [ ] Backup video recorded and tested
- [ ] Presenter knows all click paths by heart
- [ ] Disclaimer visible: *"Prototype — simulated data"*

---

## 6. Presentation Materials

### 6.1 Slides (10 slides, 2-min intro + 1-min close)
| Slide | Content |
|-------|---------|
| 1 | **Title:** LifeLink — Intelligent Emergency Response |
| 2 | **Problem:** Fragmented, reactive, blind dispatch |
| 3 | **Solution:** Real-time AI coordination platform |
| 4 | **Market:** $XB EMS software, Y% growth |
| 5 | **Demo:** "Let me show you Maria's story" |
| 6 | **Architecture:** Event-driven, modular, simulation-first |
| 7 | **Differentiation:** AI dispatch + hospital matching + citizen view |
| 8 | **Traction:** Prototype complete, pilot conversations started |
| 9 | **Ask:** $X for pilot, partnerships, team |
| 10 | **Contact:** QR code, email, LinkedIn |

### 6.2 One-Pager (Leave-behind)
- Problem/Solution in 3 bullets
- Demo screenshots with captions
- Architecture diagram
- Team + contact
- QR to demo video

### 6.3 Demo Video (Backup)
- **Recorded:** OBS, 4K, 30fps
- **Length:** 3:30 (includes narration)
- **Hosted:** YouTube (unlisted) + local MP4
- **Captions:** English (accessibility)

---

## 7. Risk Mitigation

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| **Demo environment fails** | Medium | Critical | Backup video ready; local Docker Compose tested |
| **ngrok tunnel drops** | Medium | High | Local URLs work; presenter knows local IPs |
| **WebSocket disconnects** | Low | Medium | Auto-reconnect tested; page refresh restores |
| **Data doesn't reset** | Low | High | Automated reset script between runs |
| **Presenter forgets flow** | Low | High | 5+ rehearsals; cheat sheet on confidence monitor |
| **Time overrun** | Medium | Medium | Timer visible; "skip to handoff" shortcut |
| **Audience questions derail** | Medium | Medium | "Great question — let's discuss after demo" |

---

## 8. Safety & Compliance Disclaimers (Visible During Demo)

### 8.1 On-Screen Banner (Persistent)
> **⚠️ LifeLink Prototype — Simulated Data Only**  
> This demonstration uses simulated patients, ambulances, hospitals, and GPS data. It does not connect to real emergency services. All clinical decisions require human medical professionals.

### 8.2 Verbal Disclaimer (At Start)
> *"Before we begin: LifeLink is a prototype for this product-a-thon. Everything you see — patients, ambulances, hospitals — is simulated. We do not connect to real 911 systems, and this software is not approved for clinical use. Dispatcher authority is always preserved."*

### 8.3 In UI (All Dashboards)
- Footer: `Prototype v0.1.0 — Simulated Data — Not for Clinical Use`
- Patient names: `Maria G.` (partial)
- No real PHI displayed

---

## 9. Judging Criteria Mapping

| Judging Criterion | Demo Evidence |
|-------------------|---------------|
| **Innovation** | AI dispatch with hospital capacity matching |
| **Technical Excellence** | Event-driven architecture, real-time WebSocket, modular design |
| **User Experience** | 3 distinct dashboards, citizen tracking, EMT mobile |
| **Impact** | Measurable response time reduction, quality metrics |
| **Feasibility** | Simulation-first, standards-based (FHIR-ready), phased roadmap |
| **Presentation** | Clear narrative, live demo, backup video, disclaimers |

---

## 10. Post-Demo Follow-up

| Action | Owner | Deadline |
|--------|-------|----------|
| Upload demo video (public) | PM | T+1 day |
| Share slides + one-pager | PM | T+1 day |
| Collect judge feedback | PM | T+3 days |
| Pilot interest follow-up | PM | T+7 days |
| Retrospective | Team | T+14 days |
| Archive repo (v0.1.0-demo tag) | Tech Lead | T+1 day |

---

*Demo is the product. Every feature serves the 3-minute story.*