/**
 * Replaceable fictional demo dataset for Pune Metro (no real patient data,
 * no real ambulance APIs, no external map services).
 * Aligns with LifeLink design system & backend schema concepts.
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
  x: number // 0..1000 normalized Pune Metro canvas
  y: number // 0..640 normalized Pune Metro canvas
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
    id: "addr-fcroad",
    label: "24 FC Road",
    district: "Shivajinagar",
    landmark: "East gate, next to the blue awning",
    lat: 18.5236,
    lng: 73.8412,
    point: { x: 468, y: 356 },
  },
  {
    id: "addr-prabhat",
    label: "6 Prabhat Road",
    district: "Deccan Gymkhana",
    landmark: "Lane 5 corner, beside medical store",
    lat: 18.5162,
    lng: 73.8351,
    point: { x: 315, y: 210 },
  },
  {
    id: "addr-kalyani",
    label: "18 North Main Road",
    district: "Koregaon Park",
    landmark: "Gate B, near security cabin",
    lat: 18.5362,
    lng: 73.8939,
    point: { x: 645, y: 245 },
  },
  {
    id: "addr-tilak",
    label: "12 Tilak Road",
    district: "Swargate",
    landmark: "Main entrance, opposite bus stop",
    lat: 18.5018,
    lng: 73.8636,
    point: { x: 560, y: 470 },
  },
  {
    id: "addr-karve",
    label: "90 Karve Road",
    district: "Kothrud",
    landmark: "Society driveway, Wing A",
    lat: 18.5074,
    lng: 73.8077,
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
    id: "hosp-sahyadri",
    name: "Sahyadri Care Medical Center",
    shortName: "Sahyadri Care",
    department: "Emergency department",
    district: "Koregaon Park",
    traumaLevel: 1,
    diversionStatus: "accepting",
    totalBeds: 120,
    occupiedBeds: 92,
    edAvailable: 6,
    icuAvailable: 3,
    capabilities: ["Cardiac Care", "Trauma L1", "Stroke Unit", "ICU"],
    contactPhone: "+91 20 5550 0192",
    updatedAt: "09:43",
    point: { x: 755, y: 185 },
  },
  {
    id: "hosp-deccan",
    name: "Deccan Regional Trauma Hospital",
    shortName: "Deccan Regional",
    department: "Trauma & emergency",
    district: "Hadapsar Road",
    traumaLevel: 2,
    diversionStatus: "accepting",
    totalBeds: 96,
    occupiedBeds: 74,
    edAvailable: 4,
    icuAvailable: 2,
    capabilities: ["Trauma L2", "Pediatrics", "Orthopedics"],
    contactPhone: "+91 20 5550 0174",
    updatedAt: "09:41",
    point: { x: 830, y: 465 },
  },
  {
    id: "hosp-mula",
    name: "Mula-Mutha General Hospital",
    shortName: "Mula-Mutha Gen.",
    department: "Acute care",
    district: "Deccan Gymkhana",
    traumaLevel: 2,
    diversionStatus: "limited",
    totalBeds: 110,
    occupiedBeds: 101,
    edAvailable: 1,
    icuAvailable: 0,
    capabilities: ["General ED", "Maternity", "Radiology"],
    contactPhone: "+91 20 5550 0160",
    updatedAt: "09:38",
    point: { x: 210, y: 145 },
  },
  {
    id: "hosp-parvati",
    name: "Parvati Urgent Care Center",
    shortName: "Parvati Care",
    department: "Urgent care",
    district: "Swargate",
    traumaLevel: 4,
    diversionStatus: "diverting",
    totalBeds: 42,
    occupiedBeds: 40,
    edAvailable: 0,
    icuAvailable: 0,
    capabilities: ["Minor Trauma", "Diagnostics"],
    contactPhone: "+91 20 5550 0133",
    updatedAt: "09:35",
    point: { x: 280, y: 525 },
  },
]

export const INITIAL_AMBULANCES: DemoAmbulance[] = [
  {
    id: "amb-a12",
    callSign: "A-12",
    vehicleId: "UNIT-1012",
    registration: "MH 12 LL 1012",
    type: "Advanced life support",
    shortType: "ALS",
    status: "available",
    driverName: "Rohan Deshmukh",
    crewCount: 2,
    baseStation: "Shivajinagar Bay",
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
    registration: "MH 12 LL 1007",
    type: "Advanced life support",
    shortType: "ALS",
    status: "available",
    driverName: "Priya Nair",
    crewCount: 2,
    baseStation: "Deccan Depot",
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
    registration: "MH 12 LL 1004",
    type: "Basic life support",
    shortType: "BLS",
    status: "available",
    driverName: "Amit Kulkarni",
    crewCount: 2,
    baseStation: "Kalyani Nagar Station",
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
    registration: "MH 12 LL 1011",
    type: "Advanced life support",
    shortType: "ALS",
    status: "enroute",
    driverName: "Sneha Joshi",
    crewCount: 2,
    baseStation: "Koregaon Park Bay",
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
    registration: "MH 12 LL 1009",
    type: "Basic life support",
    shortType: "BLS",
    status: "available",
    driverName: "Vikram Pawar",
    crewCount: 2,
    baseStation: "Kothrud Post",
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
    registration: "MH 12 LL 1003",
    type: "Advanced life support",
    shortType: "ALS",
    status: "transporting",
    driverName: "Ananya Patil",
    crewCount: 2,
    baseStation: "Bund Garden Hub",
    capabilities: ["Oxygen", "ECG monitor", "Stretcher"],
    point: { x: 690, y: 210 },
    updatedAt: "09:44",
  },
  {
    id: "amb-g15",
    callSign: "G-15",
    vehicleId: "UNIT-1015",
    registration: "MH 12 LL 1015",
    type: "Basic life support",
    shortType: "BLS",
    status: "offline",
    driverName: "Siddharth More",
    crewCount: 2,
    baseStation: "Swargate Garage",
    capabilities: ["Oxygen", "Stretcher"],
    point: { x: 400, y: 520 },
    updatedAt: "09:10",
  },
]

export const INITIAL_REQUESTS: DemoEmergencyRequest[] = [
  {
    id: "LL-2048",
    patientName: "Aarav Kulkarni",
    contactPhone: "+91 98200 55148",
    category: "Chest pain",
    priority: "critical",
    patientCount: 1,
    patientAge: "52",
    additionalNotes: "Caller reported sudden discomfort. Not a diagnosis.",
    address: "24 FC Road",
    district: "Shivajinagar",
    landmark: "East gate, next to the blue awning",
    point: { x: 468, y: 356 },
    stage: "reviewing",
    submittedAt: "09:41",
    updatedAt: "09:42",
    receivingHospitalId: "hosp-sahyadri",
    etaPickupMin: 6,
    distancePickupKm: 2.3,
    etaHospitalMin: 8,
    distanceHospitalKm: 3.1,
    timeline: [
      {
        id: "t-2048-1",
        label: "Request received",
        time: "09:41",
        detail: "Pickup and callback contact captured for 24 FC Road, Shivajinagar.",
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
    patientName: "Meera Iyer",
    contactPhone: "+91 98200 55181",
    category: "Accident or injury",
    priority: "high",
    patientCount: 1,
    address: "6 Prabhat Road",
    district: "Deccan Gymkhana",
    landmark: "Lane 5 corner, beside medical store",
    point: { x: 315, y: 210 },
    stage: "enroute_pickup",
    submittedAt: "09:38",
    updatedAt: "09:43",
    assignedAmbulanceId: "amb-d11",
    receivingHospitalId: "hosp-sahyadri",
    etaPickupMin: 5,
    distancePickupKm: 1.9,
    timeline: [
      { id: "t-2047-1", label: "Request received", time: "09:38", actor: "patient" },
      { id: "t-2047-2", label: "Ambulance assigned", time: "09:39", detail: "Unit D-11 assigned.", actor: "dispatcher" },
      { id: "t-2047-3", label: "Driver accepted", time: "09:40", detail: "Sneha Joshi confirmed.", actor: "driver" },
      { id: "t-2047-4", label: "Ambulance en route", time: "09:41", actor: "driver" },
    ],
  },
  {
    id: "LL-2046",
    patientName: "Arjun Verma",
    contactPhone: "+91 98200 55126",
    category: "Breathing difficulty",
    priority: "high",
    patientCount: 1,
    address: "18 North Main Road",
    district: "Koregaon Park",
    landmark: "Gate B, near security cabin",
    point: { x: 645, y: 245 },
    stage: "enroute_hospital",
    submittedAt: "09:24",
    updatedAt: "09:42",
    assignedAmbulanceId: "amb-f03",
    receivingHospitalId: "hosp-sahyadri",
    hospitalAcknowledged: false,
    etaHospitalMin: 7,
    distanceHospitalKm: 2.6,
    timeline: [
      { id: "t-2046-1", label: "Request received", time: "09:24", actor: "patient" },
      { id: "t-2046-2", label: "Ambulance assigned", time: "09:26", detail: "Unit F-03 assigned.", actor: "dispatcher" },
      { id: "t-2046-3", label: "Patient onboard", time: "09:38", actor: "driver" },
      { id: "t-2046-4", label: "En route to hospital", time: "09:39", detail: "Sahyadri Care Medical Center.", actor: "driver" },
    ],
  },
  {
    id: "LL-2045",
    patientName: "Kavita Bhosale",
    contactPhone: "+91 98200 55155",
    category: "General medical emergency",
    priority: "standard",
    patientCount: 1,
    address: "12 Tilak Road",
    district: "Swargate",
    point: { x: 560, y: 470 },
    stage: "received",
    submittedAt: "09:36",
    updatedAt: "09:36",
    receivingHospitalId: "hosp-deccan",
    timeline: [
      { id: "t-2045-1", label: "Request received", time: "09:36", actor: "patient" },
    ],
  },
  {
    id: "LL-1984",
    patientName: "Aarav Kulkarni",
    contactPhone: "+91 98200 55148",
    category: "General medical emergency",
    priority: "standard",
    patientCount: 1,
    address: "24 FC Road",
    district: "Shivajinagar",
    point: { x: 468, y: 356 },
    stage: "handover_completed",
    submittedAt: "18 Dec · 15:20",
    updatedAt: "18 Dec · 15:52",
    assignedAmbulanceId: "amb-b07",
    receivingHospitalId: "hosp-sahyadri",
    hospitalAcknowledged: true,
    timeline: [
      { id: "t-1984-1", label: "Request received", time: "15:20", actor: "patient" },
      { id: "t-1984-2", label: "Ambulance assigned", time: "15:22", detail: "Unit B-07 assigned.", actor: "dispatcher" },
      { id: "t-1984-3", label: "Handover completed", time: "15:52", detail: "Sahyadri Care Medical Center.", actor: "hospital" },
    ],
  },
  {
    id: "LL-1766",
    patientName: "Aarav Kulkarni",
    contactPhone: "+91 98200 55148",
    category: "Accident or injury",
    priority: "high",
    patientCount: 1,
    address: "6 Prabhat Road",
    district: "Deccan Gymkhana",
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
    message: "LL-2048 (Chest pain · 24 FC Road, Shivajinagar) requires unit assignment.",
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
    message: "Handover was recorded at Sahyadri Care Medical Center on 18 Dec.",
    time: "18 Dec",
    tone: "success",
    read: true,
  },
]

export const INITIAL_HANDOVERS: DemoHandoverRecord[] = [
  {
    id: "HO-902",
    requestId: "LL-1984",
    hospitalId: "hosp-sahyadri",
    hospitalName: "Sahyadri Care Medical Center",
    ambulanceCallSign: "B-07",
    driverName: "Priya Nair",
    category: "General medical emergency",
    priority: "standard",
    arrivedAt: "18 Dec · 15:46",
    completedAt: "18 Dec · 15:52",
    receivingTeam: "ED Bay 3 · Nurse Shinde",
  },
  {
    id: "HO-901",
    requestId: "LL-1979",
    hospitalId: "hosp-deccan",
    hospitalName: "Deccan Regional Trauma Hospital",
    ambulanceCallSign: "A-12",
    driverName: "Rohan Deshmukh",
    category: "Accident or injury",
    priority: "high",
    arrivedAt: "17 Dec · 11:20",
    completedAt: "17 Dec · 11:28",
    receivingTeam: "Trauma Bay 1 · Dr. K. Shah",
  },
  {
    id: "HO-898",
    requestId: "LL-1972",
    hospitalId: "hosp-sahyadri",
    hospitalName: "Sahyadri Care Medical Center",
    ambulanceCallSign: "D-11",
    driverName: "Sneha Joshi",
    category: "Chest pain",
    priority: "critical",
    arrivedAt: "16 Dec · 21:05",
    completedAt: "16 Dec · 21:11",
    receivingTeam: "Cardiac Bay A · Dr. R. Sawant",
  },
]

export const INITIAL_USERS: DemoUserRecord[] = [
  { id: "u-1", name: "Aarav Kulkarni", email: "aarav.kulkarni@demo.in", role: "Patient", unitOrFacility: "Shivajinagar, Pune", status: "Active", lastActive: "09:42" },
  { id: "u-2", name: "Neha Sharma", email: "nsharma@lifelink.demo", role: "Dispatcher", unitOrFacility: "Pune Central Dispatch Desk", status: "Active", lastActive: "09:44" },
  { id: "u-3", name: "Rohan Deshmukh", email: "rdeshmukh@lifelink.demo", role: "Driver / EMT", unitOrFacility: "Unit A-12 (ALS)", status: "Active", lastActive: "09:44" },
  { id: "u-4", name: "Priya Nair", email: "pnair@lifelink.demo", role: "Driver / EMT", unitOrFacility: "Unit B-07 (ALS)", status: "Active", lastActive: "09:41" },
  { id: "u-5", name: "Dr. Aditi Gokhale", email: "agokhale@sahyadricare.demo", role: "Hospital Staff", unitOrFacility: "Sahyadri Care Medical Center", status: "Active", lastActive: "09:43" },
  { id: "u-6", name: "Siddharth More", email: "smore@lifelink.demo", role: "Driver / EMT", unitOrFacility: "Unit G-15 (BLS)", status: "Inactive", lastActive: "Yesterday" },
  { id: "u-7", name: "Rajesh Menon", email: "admin@lifelink.demo", role: "Super Admin", unitOrFacility: "Pune Operations Admin", status: "Active", lastActive: "09:30" },
]

export const INITIAL_AUDIT_LOGS: DemoAuditLog[] = [
  { id: "aud-1", timestamp: "09:43:12", actor: "Dr. Aditi Gokhale", role: "Hospital Staff", action: "Capacity updated", target: "Sahyadri Care Medical Center (ED: 6)", outcome: "Recorded" },
  { id: "aud-2", timestamp: "09:42:08", actor: "Neha Sharma", role: "Dispatcher", action: "Opened request review", target: "LL-2048", outcome: "Recorded" },
  { id: "aud-3", timestamp: "09:41:02", actor: "Aarav Kulkarni", role: "Patient", action: "Created emergency request", target: "LL-2048 · 24 FC Road, Shivajinagar", outcome: "Recorded" },
  { id: "aud-4", timestamp: "09:39:51", actor: "Neha Sharma", role: "Dispatcher", action: "Assigned ambulance", target: "D-11 → LL-2047", outcome: "Recorded" },
  { id: "aud-5", timestamp: "09:35:19", actor: "System Simulator", role: "System", action: "Diversion status warning", target: "Parvati Urgent Care Center", outcome: "Warning" },
  { id: "aud-6", timestamp: "09:12:44", actor: "Unknown client", role: "Unauthenticated", action: "Staff route access attempt", target: "/dispatch", outcome: "Blocked" },
]
