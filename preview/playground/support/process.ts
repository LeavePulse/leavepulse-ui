// Shared by the preview entries that came from process.ts.
import { type PipelineStep, type StepStatus } from "../../../src"

// Processes: components built from ideas seen in other kits, written from scratch.
// Each array lands in the section it is named after (see registry.ts).
/* A deploy, as a CI run reports it: the app only ever sends statuses and times. */
export const deploySteps = (): PipelineStep[] => [
  { key: "checkout", label: "Checkout", status: "pending", description: "git fetch origin main" },
  {
    key: "build",
    label: "Build image",
    status: "pending",
    description: "docker build -t panel:4.2.0",
    steps: [
      { key: "deps", label: "Install dependencies", status: "pending" },
      { key: "compile", label: "Compile", status: "pending" },
      { key: "bundle", label: "Bundle assets", status: "pending" },
    ],
  },
  { key: "test", label: "Tests", status: "pending", description: "412 specs" },
  { key: "lint", label: "Lint docs", status: "pending", description: "Only on docs changes" },
  { key: "deploy", label: "Deploy", status: "pending", description: "nevery-1, nevery-2" },
]

/* Statuses as a thumb frame: the same run, one step further each time. */
export const thumbRun = (statuses: StepStatus[]): PipelineStep[] =>
  ["Checkout", "Build", "Test", "Deploy"].map((label, i) => ({
    label,
    status: statuses[i],
    duration: statuses[i] === "success" ? [4200, 72000, 38000, 15000][i] : undefined,
  }))
