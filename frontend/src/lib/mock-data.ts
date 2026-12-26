/**
 * Replaceable fictional demo dataset for Juniper District (no real patient data,
 * no real ambulance APIs, no external map services).
 * Aligns with LifeLink Figma design reference & backend schema concepts.
 */

export type DemoPriority = "critical" | "high" | "standard"

export type DemoJourneyStage =
  | "received"
  | "reviewing"
  | "assigned"
  | "driver_accepted"
  | "enroute_pickup"
  | "arrived_pickup"
  | "patient_onboard"
  | "enroute_hospital"
  | "arrived_hospital"
  | "handover_completed"
  | "cancelled"

export const JOURNEY_STAGES: {
  key: Exclude<DemoJourneyStage, "cancelled">
  label: string
  shortLabel: string
  description: string
}[] = [
  {
    key: "received",
    label: "Request received",
    shortLabel: "Received",
    description: "Pickup location and contact details captured.",
  },
  {
    key: "reviewing",
    label: "Dispatcher reviewing",
    shortLabel: "Review",
    description: "Comparing suitable nearby ambulances.",
  },
  {
    key: "assigned",
    label: "Ambulance assigned",
    shortLabel: "Assigned",
    description: "Awaiting driver acknowledgement.",
  },
  {
    key: "driver_accepted",
    label: "Driver accepted",
    shortLabel: "Accepted",
    description: "Crew confirmed the assignment.",
  },
  {
    key: "enroute_pickup",
    label: "Ambulance en route",
    shortLabel: "En route",
    description: "Crew is travelling toward pickup location.",
  },
  {
    key: "arrived_pickup",
    label: "Ambulance arrived",
    shortLabel: "Arrived",
    description: "Crew has reached the pickup spot.",
  },
  {
    key: "patient_onboard",
    label: "Patient onboard",
    shortLabel: "Onboard",
    description: "Patient loaded and prepared for transport.",
  },
  {
    key: "enroute_hospital",
    label: "En route to hospital",
    shortLabel: "Transport",
    description: "Transporting to receiving emergency department.",
  },
  {
    key: "arrived_hospital",
    label: "Hospital arrival",
    shortLabel: "At hospital",
    description: "Crew arrived at receiving facility bay.",
  },
  {
    key: "handover_completed",
    label: "Handover completed",
    shortLabel: "Handover",
    description: "Receiving care team acknowledged handover.",
  },
]

export interface MapPoint {
  x: number // 0..1000 normalized Juniper District canvas
  y: number // 0..640 normalized Juniper District canvas
}

export interface PresetAddress {
  id: string
  label: string
  district: string
  landmark: string
  lat: number
  lng: number
  point: MapPoint
}

export const PRESET_ADDRESSES: PresetAddress[] = [
  {
    id: "addr-juniper",
    label: "24 Juniper Lane",
    district: "Juniper District",
    landmark: "East entrance, next to the blue doors",
    lat: 40.7484,
    lng: -73.9857,
    point: { x: 468, y: 356 },
  },
  {
    id: "addr-birch",
    label: "6 Birch Square",
    district: "Birch Square",
    landmark: "North plaza, near fountain",
    lat: 40.7565,
    lng: -73.9855,
    point: { x: 315, y: 210 },
  },
  {
    id: "addr-clover",
    label: "18 Clover Grove",
    district: "Clover Grove",
    landmark: "Main gate, lobby B",
    lat: 40.752,
    lng: -73.97,
    point: { x: 645, y: 245 },
  },
  {
    id: "addr-aspen",
    label: "12 Aspen Way",
    district: "Aspen Heights",
    landmark: "Corner store side entrance",
    lat: 40.741,
    lng: -73.978,
    point: { x: 560, y: 470 },
  },
  {
    id: "addr-maple",
    label: "90 Maple Terrace",
    district: "Westbridge",
    landmark: "Community center driveway",
    lat: 40.746,
    lng: -73.994,
    point: { x: 220, y: 425 },
  },
]

export const EMERGENCY_CATEGORIES = [
  "Accident or injury",
  "Breathing difficulty",
  "Chest pain",
  "Unconscious patient",
  "Pregnancy-related emergency",
  "General medical emergency",
  "Other",
] as const

export interface DemoHospital {
  id: string
  name: string
  shortName: string
  department: string
  district: string
  traumaLevel: number
  diversionStatus: "accepting" | "limited" | "diverting"
  totalBeds: number
  occupiedBeds: number
  edAvailable: number
  icuAvailable: number
  capabilities: string[]
  contactPhone: string
  updatedAt: string
  point: MapPoint
}

export interface DemoAmbulance {
  id: string
  callSign: string
  vehicleId: string
  registration: string
  type: "Advanced life support" | "Basic life support"
  shortType: "ALS" | "BLS"
  status: "available" | "assigned" | "enroute" | "transporting" | "offline" | "maintenance"
  driverName: string
  crewCount: number
  baseStation: string
  capabilities: string[]
  etaToPickupMin?: number
  distanceKm?: number
  recommended?: boolean
  point: MapPoint
  updatedAt: string
}

export interface DemoEmergencyRequest {
  id: string // e.g., LL-2048
  patientName: string
  contactPhone: string
  category: string
  priority: DemoPriority
  patientCount: number
  patientAge?: string
  additionalNotes?: string
  address: string
  district: string
  landmark?: string
  point: MapPoint
  stage: DemoJourneyStage
  submittedAt: string
  updatedAt: string
  assignedAmbulanceId?: string
  receivingHospitalId?: string
  hospitalAcknowledged?: boolean
  etaPickupMin?: number
  distancePickupKm?: number
  etaHospitalMin?: number
  distanceHospitalKm?: number
  isUnresponsive?: boolean
  cancellationReason?: string
  timeline: {
    id: string
    label: string
    time: string
    detail?: string
    actor: "patient" | "system" | "dispatcher" | "driver" | "hospital"
  }[]
}

export interface DemoNotification {
  id: string
  requestId?: string
  role: "patient" | "dispatcher" | "driver" | "hospital" | "admin" | "all"
  title: string
  message: string
  time: string
  tone: "info" | "success" | "warning" | "error"
  read: boolean
}

export interface DemoHandoverRecord {
  id: string
  requestId: string
  hospitalId: string
  hospitalName: string
  ambulanceCallSign: string
  driverName: string
  category: string
  priority: DemoPriority
  arrivedAt: string
  completedAt: string
  receivingTeam: string
}

export interface DemoUserRecord {
  id: string
  name: string
  email: string
  role: "Patient" | "Dispatcher" | "Driver / EMT" | "Hospital Staff" | "Super Admin"
  unitOrFacility: string
  status: "Active" | "Inactive"
  lastActive: string
}

export interface DemoAuditLog {
  id: string
  timestamp: string
  actor: string
  role: string
  action: string
  target: string
  outcome: "Recorded" | "Warning" | "Blocked"
}

export const INITIAL_HOSPITALS: DemoHospital[] = [
  {
    id: "hosp-cedar",
    name: "Cedar Point Medical Center",
    shortName: "Cedar Point",
    department: "Emergency department",
    district: "Cedar Point",
    traumaLevel: 1,
    diversionStatus: "accepting",
    totalBeds: 120,
    occupiedBeds: 92,
    edAvailable: 6,
    icuAvailable: 3,
    capabilities: ["Cardiac Care", "Trauma L1", "Stroke Unit", "ICU"],
    contactPhone: "(202) 555-0192",
    updatedAt: "09:43",
    point: { x: 755, y: 185 },
  },
  {
    id: "hosp-harbor",
    name: "Harborview Regional Hospital",
    shortName: "Harborview",
    department: "Trauma & emergency",
    district: "Harbor East",
    traumaLevel: 2,
    diversionStatus: "accepting",
    totalBeds: 96,
    occupiedBeds: 74,
    edAvailable: 4,
    icuAvailable: 2,
    capabilities: ["Trauma L2", "Pediatrics", "Orthopedics"],
    contactPhone: "(202) 555-0174",
    updatedAt: "09:41",
    point: { x: 830, y: 465 },
  },
  {
    id: "hosp-metro",
    name: "Metro General Hospital",
    shortName: "Metro General",
    department: "Acute care",
    district: "Northbridge",
    traumaLevel: 2,
    diversionStatus: "limited",
    totalBeds: 110,
    occupiedBeds: 101,
    edAvailable: 1,
    icuAvailable: 0,
    capabilities: ["General ED", "Maternity", "Radiology"],
    contactPhone: "(202) 555-0160",
    updatedAt: "09:38",
    point: { x: 210, y: 145 },
  },
  {
    id: "hosp-pinecrest",
    name: "Pinecrest Urgent Care Center",
    shortName: "Pinecrest",
    department: "Urgent care",
    district: "South Park",
    traumaLevel: 4,
    diversionStatus: "diverting",
    totalBeds: 42,
    occupiedBeds: 40,
    edAvailable: 0,
    icuAvailable: 0,
    capabilities: ["Minor Trauma", "Diagnostics"],
    contactPhone: "(202) 555-0133",
    updatedAt: "09:35",
    point: { x: 280, y: 525 },
  },
]

export const INITIAL_AMBULANCES: DemoAmbulance[] = [
  {
    id: "amb-a12",
    callSign: "A-12",
    vehicleId: "UNIT-1012",
    registration: "SIM-012",
    type: "Advanced life support",
    shortType: "ALS",
    status: "available",
    driverName: "Jordan Lee",
    crewCount: 2,
    baseStation: "Central Juniper Bay",
    capabilities: ["Oxygen", "ECG monitor", "Defibrillator", "Stretcher"],
    etaToPickupMin: 6,
    distanceKm: 2.3,
    recommended: true,
    point: { x: 350, y: 295 },
    updatedAt: "09:44",
  },
  {
    id: "amb-b07",
    callSign: "B-07",
    vehicleId: "UNIT-1007",
    registration: "SIM-007",
    type: "Advanced life support",
    shortType: "ALS",
    status: "available",
    driverName: "Priya Nair",
    crewCount: 2,
    baseStation: "Birch Square Depot",
    capabilities: ["Oxygen", "ECG monitor", "Stretcher"],
    etaToPickupMin: 9,
    distanceKm: 3.8,
    point: { x: 585, y: 215 },
    updatedAt: "09:44",
  },
  {
    id: "amb-c04",
    callSign: "C-04",
    vehicleId: "UNIT-1004",
    registration: "SIM-004",
    type: "Basic life support",
    shortType: "BLS",
    status: "available",
    driverName: "Marcus Chen",
    crewCount: 2,
    baseStation: "Clover Station",
    capabilities: ["Oxygen", "First aid", "Stretcher"],
    etaToPickupMin: 11,
    distanceKm: 4.4,
    point: { x: 645, y: 405 },
    updatedAt: "09:42",
  },
  {
    id: "amb-d11",
    callSign: "D-11",
    vehicleId: "UNIT-1011",
    registration: "SIM-011",
    type: "Advanced life support",
    shortType: "ALS",
    status: "enroute",
    driverName: "Elena Brooks",
    crewCount: 2,
    baseStation: "Harborview Bay",
    capabilities: ["Oxygen", "ECG monitor", "Ventilator", "Stretcher"],
    etaToPickupMin: 5,
    distanceKm: 1.9,
    point: { x: 280, y: 255 },
    updatedAt: "09:44",
  },
  {
    id: "amb-e09",
    callSign: "E-09",
    vehicleId: "UNIT-1009",
    registration: "SIM-009",
    type: "Basic life support",
    shortType: "BLS",
    status: "available",
    driverName: "David Okafor",
    crewCount: 2,
    baseStation: "Westbridge Post",
    capabilities: ["Oxygen", "Stretcher", "Splints"],
    etaToPickupMin: 13,
    distanceKm: 5.1,
    point: { x: 190, y: 365 },
    updatedAt: "09:41",
  },
  {
    id: "amb-f03",
    callSign: "F-03",
    vehicleId: "UNIT-1003",
    registration: "SIM-003",
    type: "Advanced life support",
    shortType: "ALS",
    status: "transporting",
    driverName: "Hannah Patel",
    crewCount: 2,
    baseStation: "Northbridge Hub",
    capabilities: ["Oxygen", "ECG monitor", "Stretcher"],
    point: { x: 690, y: 210 },
    updatedAt: "09:44",
  },
  {
    id: "amb-g15",
    callSign: "G-15",
    vehicleId: "UNIT-1015",
    registration: "SIM-015",
    type: "Basic life support",
    shortType: "BLS",
    status: "offline",
    driverName: "Sam Rivera",
    crewCount: 2,
    baseStation: "South Park Garage",
    capabilities: ["Oxygen", "Stretcher"],
    point: { x: 400, y: 520 },
    updatedAt: "09:10",
  },
]

export const INITIAL_REQUESTS: DemoEmergencyRequest[] = [
  {
    id: "LL-2048",
    patientName: "Alex Morgan",
    contactPhone: "(202) 555-0148",
    category: "Chest pain",
    priority: "critical",
    patientCount: 1,
    patientAge: "52",
    additionalNotes: "Caller reported sudden discomfort. Not a diagnosis.",
    address: "24 Juniper Lane",
    district: "Juniper District",
    landmark: "East entrance, next to the blue doors",
    point: { x: 468, y: 356 },
    stage: "reviewing",
    submittedAt: "09:41",
    updatedAt: "09:42",
    receivingHospitalId: "hosp-cedar",
    etaPickupMin: 6,
    distancePickupKm: 2.3,
    etaHospitalMin: 8,
    distanceHospitalKm: 3.1,
    timeline: [
      {
        id: "t-2048-1",
        label: "Request received",
        time: "09:41",
        detail: "Pickup and callback contact captured for 24 Juniper Lane.",
        actor: "patient",
      },
      {
        id: "t-2048-2",
        label: "Dispatcher reviewing",
        time: "09:42",
        detail: "Awaiting unit selection and crew confirmation.",
        actor: "dispatcher",
      },
    ],
  },
  {
    id: "LL-2047",
    patientName: "Maya Lin",
    contactPhone: "(202) 555-0181",
    category: "Accident or injury",
    priority: "high",
    patientCount: 1,
    address: "6 Birch Square",
    district: "Birch Square",
    landmark: "North plaza, near fountain",
    point: { x: 315, y: 210 },
    stage: "enroute_pickup",
    submittedAt: "09:38",
    updatedAt: "09:43",
    assignedAmbulanceId: "amb-d11",
    receivingHospitalId: "hosp-cedar",
    etaPickupMin: 5,
    distancePickupKm: 1.9,
    timeline: [
      { id: "t-2047-1", label: "Request received", time: "09:38", actor: "patient" },
      { id: "t-2047-2", label: "Ambulance assigned", time: "09:39", detail: "Unit D-11 assigned.", actor: "dispatcher" },
      { id: "t-2047-3", label: "Driver accepted", time: "09:40", detail: "Elena Brooks confirmed.", actor: "driver" },
      { id: "t-2047-4", label: "Ambulance en route", time: "09:41", actor: "driver" },
    ],
  },
  {
    id: "LL-2046",
    patientName: "Omar Hassan",
    contactPhone: "(202) 555-0126",
    category: "Breathing difficulty",
    priority: "high",
    patientCount: 1,
    address: "18 Clover Grove",
    district: "Clover Grove",
    landmark: "Main gate, lobby B",
    point: { x: 645, y: 245 },
    stage: "enroute_hospital",
    submittedAt: "09:24",
    updatedAt: "09:42",
    assignedAmbulanceId: "amb-f03",
    receivingHospitalId: "hosp-cedar",
    hospitalAcknowledged: false,
    etaHospitalMin: 7,
    distanceHospitalKm: 2.6,
    timeline: [
      { id: "t-2046-1", label: "Request received", time: "09:24", actor: "patient" },
      { id: "t-2046-2", label: "Ambulance assigned", time: "09:26", detail: "Unit F-03 assigned.", actor: "dispatcher" },
      { id: "t-2046-3", label: "Patient onboard", time: "09:38", actor: "driver" },
      { id: "t-2046-4", label: "En route to hospital", time: "09:39", detail: "Cedar Point Medical Center.", actor: "driver" },
    ],
  },
  {
    id: "LL-2045",
    patientName: "Claire Bennett",
    contactPhone: "(202) 555-0155",
    category: "General medical emergency",
    priority: "standard",
    patientCount: 1,
    address: "12 Aspen Way",
    district: "Aspen Heights",
    point: { x: 560, y: 470 },
    stage: "received",
    submittedAt: "09:36",
    updatedAt: "09:36",
    receivingHospitalId: "hosp-harbor",
    timeline: [
      { id: "t-2045-1", label: "Request received", time: "09:36", actor: "patient" },
    ],
  },
  {
    id: "LL-1984",
    patientName: "Alex Morgan",
    contactPhone: "(202) 555-0148",
    category: "General medical emergency",
    priority: "standard",
    patientCount: 1,
    address: "24 Juniper Lane",
    district: "Juniper District",
    point: { x: 468, y: 356 },
    stage: "handover_completed",
    submittedAt: "18 Dec · 15:20",
    updatedAt: "18 Dec · 15:52",
    assignedAmbulanceId: "amb-b07",
    receivingHospitalId: "hosp-cedar",
    hospitalAcknowledged: true,
    timeline: [
      { id: "t-1984-1", label: "Request received", time: "15:20", actor: "patient" },
      { id: "t-1984-2", label: "Ambulance assigned", time: "15:22", detail: "Unit B-07 assigned.", actor: "dispatcher" },
      { id: "t-1984-3", label: "Handover completed", time: "15:52", detail: "Cedar Point Medical Center.", actor: "hospital" },
    ],
  },
  {
    id: "LL-1766",
    patientName: "Alex Morgan",
    contactPhone: "(202) 555-0148",
    category: "Accident or injury",
    priority: "high",
    patientCount: 1,
    address: "6 Birch Square",
    district: "Birch Square",
    point: { x: 315, y: 210 },
    stage: "cancelled",
    submittedAt: "02 Dec · 17:08",
    updatedAt: "02 Dec · 17:11",
    cancellationReason: "Caller cancelled before dispatch",
    timeline: [
      { id: "t-1766-1", label: "Request received", time: "17:08", actor: "patient" },
      { id: "t-1766-2", label: "Request cancelled", time: "17:11", detail: "No unit was assigned.", actor: "patient" },
    ],
  },
]

export const INITIAL_NOTIFICATIONS: DemoNotification[] = [
  {
    id: "n-1",
    requestId: "LL-2048",
    role: "patient",
    title: "Request received",
    message: "LL-2048 is awaiting dispatcher review. No ambulance has been assigned yet.",
    time: "09:41",
    tone: "info",
    read: false,
  },
  {
    id: "n-2",
    requestId: "LL-2048",
    role: "dispatcher",
    title: "Critical request pending review",
    message: "LL-2048 (Chest pain · 24 Juniper Lane) requires unit assignment.",
    time: "09:41",
    tone: "warning",
    read: false,
  },
  {
    id: "n-3",
    requestId: "LL-2046",
    role: "hospital",
    title: "Incoming patient approaching",
    message: "Ambulance F-03 is transporting LL-2046 (Breathing difficulty). ETA 7 min.",
    time: "09:42",
    tone: "warning",
    read: false,
  },
  {
    id: "n-4",
    requestId: "LL-1984",
    role: "patient",
    title: "Journey completed",
    message: "Handover was recorded at Cedar Point Medical Center on 18 Dec.",
    time: "18 Dec",
    tone: "success",
    read: true,
  },
]

export const INITIAL_HANDOVERS: DemoHandoverRecord[] = [
  {
    id: "HO-902",
    requestId: "LL-1984",
    hospitalId: "hosp-cedar",
    hospitalName: "Cedar Point Medical Center",
    ambulanceCallSign: "B-07",
    driverName: "Priya Nair",
    category: "General medical emergency",
    priority: "standard",
    arrivedAt: "18 Dec · 15:46",
    completedAt: "18 Dec · 15:52",
    receivingTeam: "ED Bay 3 · Nurse Morales",
  },
  {
    id: "HO-901",
    requestId: "LL-1979",
    hospitalId: "hosp-harbor",
    hospitalName: "Harborview Regional Hospital",
    ambulanceCallSign: "A-12",
    driverName: "Jordan Lee",
    category: "Accident or injury",
    priority: "high",
    arrivedAt: "17 Dec · 11:20",
    completedAt: "17 Dec · 11:28",
    receivingTeam: "Trauma Bay 1 · Dr. K. Shah",
  },
  {
    id: "HO-898",
    requestId: "LL-1972",
    hospitalId: "hosp-cedar",
    hospitalName: "Cedar Point Medical Center",
    ambulanceCallSign: "D-11",
    driverName: "Elena Brooks",
    category: "Chest pain",
    priority: "critical",
    arrivedAt: "16 Dec · 21:05",
    completedAt: "16 Dec · 21:11",
    receivingTeam: "Cardiac Bay A · Dr. R. Lewis",
  },
]

export const INITIAL_USERS: DemoUserRecord[] = [
  { id: "u-1", name: "Alex Morgan", email: "alex.morgan@demo.local", role: "Patient", unitOrFacility: "Juniper District", status: "Active", lastActive: "09:42" },
  { id: "u-2", name: "Maya Kapoor", email: "mkapoor@lifelink.demo", role: "Dispatcher", unitOrFacility: "Central Dispatch Desk", status: "Active", lastActive: "09:44" },
  { id: "u-3", name: "Jordan Lee", email: "jlee@lifelink.demo", role: "Driver / EMT", unitOrFacility: "Unit A-12 (ALS)", status: "Active", lastActive: "09:44" },
  { id: "u-4", name: "Priya Nair", email: "pnair@lifelink.demo", role: "Driver / EMT", unitOrFacility: "Unit B-07 (ALS)", status: "Active", lastActive: "09:41" },
  { id: "u-5", name: "Dr. Sarah Kim", email: "skim@cedarpoint.demo", role: "Hospital Staff", unitOrFacility: "Cedar Point Medical Center", status: "Active", lastActive: "09:43" },
  { id: "u-6", name: "Sam Rivera", email: "srivera@lifelink.demo", role: "Driver / EMT", unitOrFacility: "Unit G-15 (BLS)", status: "Inactive", lastActive: "Yesterday" },
  { id: "u-7", name: "Daniel Park", email: "admin@lifelink.demo", role: "Super Admin", unitOrFacility: "Operations Administration", status: "Active", lastActive: "09:30" },
]

export const INITIAL_AUDIT_LOGS: DemoAuditLog[] = [
  { id: "aud-1", timestamp: "09:43:12", actor: "Dr. Sarah Kim", role: "Hospital Staff", action: "Capacity updated", target: "Cedar Point Medical Center (ED: 6)", outcome: "Recorded" },
  { id: "aud-2", timestamp: "09:42:08", actor: "Maya Kapoor", role: "Dispatcher", action: "Opened request review", target: "LL-2048", outcome: "Recorded" },
  { id: "aud-3", timestamp: "09:41:02", actor: "Alex Morgan", role: "Patient", action: "Created emergency request", target: "LL-2048 · 24 Juniper Lane", outcome: "Recorded" },
  { id: "aud-4", timestamp: "09:39:51", actor: "Maya Kapoor", role: "Dispatcher", action: "Assigned ambulance", target: "D-11 → LL-2047", outcome: "Recorded" },
  { id: "aud-5", timestamp: "09:35:19", actor: "System Simulator", role: "System", action: "Diversion status warning", target: "Pinecrest Urgent Care Center", outcome: "Warning" },
  { id: "aud-6", timestamp: "09:12:44", actor: "Unknown client", role: "Unauthenticated", action: "Staff route access attempt", target: "/dispatch", outcome: "Blocked" },
]
