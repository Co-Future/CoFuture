// pnpm sim:live – colleagues keep answering while you use the app. Duration: SIMULATION_MINUTES (default 15).
import { it } from "vitest";
import { live } from "./engine";

const minutes = Number(process.env.SIMULATION_MINUTES ?? 15);
// Old and new features together: the structure analysis (ADR 014) runs unless ANALYSIS_STRUCTURES=off.
if (process.env.ANALYSIS_STRUCTURES !== "off") process.env.ANALYSIS_STRUCTURES = "on";

it(`live simulation for ${minutes} minutes`, async () => {
  await live(minutes);
}, (minutes + 10) * 60_000);
