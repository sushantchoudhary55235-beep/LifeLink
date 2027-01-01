/**
 * Replaceable fictional demo dataset for Midtown Manhattan (demo region) (no real patient data,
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
    label: "Dispatcher is reviewing your request",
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
    label: "Ambulance on the way",
    shortLabel: "On the way",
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
    label: "On the way to hospital",
    shortLabel: "To hospital",
    description: "Transporting to receiving emergency department.",
  },
  {
    key: "arrived_hospital",
    label: "Arrived at hospital",
    shortLabel: "At hospital",
    description: "Crew arrived at receiving facility bay.",
  },
  {
    key: "handover_completed",
    label: "Patient handed over",
    shortLabel: "Handed over",
    description: "Receiving care team acknowledged handover.",
  },
]

export interface MapPoint {
  x: number // 0..1000 normalized Midtown Manhattan (demo region) canvas
  y: number // 0..640 normalized Midtown Manhattan (demo region) canvas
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
    id: "pune-ghorpadi",
    label: "Ghorpadi",
    district: "Ghorpadi",
    landmark: "Near Ghorpadi Bus Depot",
    lat: 18.5070,
    lng: 73.8890,
    point: { x: 680, y: 210 },
  },
  {
    id: "pune-koregaon",
    label: "Koregaon Park",
    district: "Koregaon Park",
    landmark: "Near Bund Garden Road",
    lat: 18.5362,
    lng: 73.8958,
    point: { x: 115, y: 185 },
  },
  {
    id: "pune-kothrud",
    label: "Kothrud",
    district: "Kothrud",
    landmark: "Near Kothrud Bus Depot",
    lat: 18.5074,
    lng: 73.8077,
    point: { x: 530, y: 460 },
  },
  {
    id: "pune-hadapsar",
    label: "Hadapsar",
    district: "Hadapsar",
    landmark: "Near Hadapsar Depot",
    lat: 18.5089,
    lng: 73.9450,
    point: { x: 280, y: 340 },
  },
  {
    id: "pune-viman",
    label: "Viman Nagar",
    district: "Viman Nagar",
    landmark: "Near Viman Nagar Depot",
    lat: 18.5679,
    lng: 73.9143,
    point: { x: 320, y: 120 },
  },
  {
    id: "pune-shivajinagar",
    label: "Shivajinagar",
    district: "Shivajinagar",
    landmark: "Near Shivajinagar Depot",
    lat: 18.5308,
    lng: 73.8458,
    point: { x: 630, y: 200 },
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
  lat?: number
  lng?: number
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

export const INITIAL_HOSPITALS: DemoHospital[] = [];
export const INITIAL_AMBULANCES: DemoAmbulance[] = [];
export const INITIAL_REQUESTS: DemoEmergencyRequest[] = [];
export const INITIAL_NOTIFICATIONS: DemoNotification[] = [];
export const INITIAL_HANDOVERS: DemoHandoverRecord[] = [];
export const INITIAL_USERS: DemoUserRecord[] = [];
export const INITIAL_AUDIT_LOGS: DemoAuditLog[] = [];
