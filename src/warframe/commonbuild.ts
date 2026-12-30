import { NormalMod } from "./codex";

export interface CommonBuild {
  id: string;
  baseId: string;
  tags: string[];
  type: string;
  testMod(mod: NormalMod, replacing?: NormalMod): number;
  testMods?(mods: NormalMod[], replacing?: NormalMod): number[];
  isValidMod(mod: NormalMod, replacing?: NormalMod): boolean;
  isValidStance?(mod: NormalMod, replacing?: NormalMod): boolean;
  mods: NormalMod[];
  allMods?: NormalMod[];
  stance?: NormalMod;
}
