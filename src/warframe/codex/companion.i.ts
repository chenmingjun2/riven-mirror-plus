import { Damage } from "./weapon.i";

export interface CompanionAttack {
  AttackName?: string;
  CritChance?: number;
  CritMultiplier?: number;
  StatusChance?: number;
  Damage?: Damage;
  TotalDamage?: number;
}

/** 同伴信息 */
export interface CompanionData {
  id: string;
  className?: string;
  type?: string;
  category?: string;
  description?: string;
  tags?: string[];
  health?: number;
  shield?: number;
  armor?: number;
  polarities?: string;
  damage?: Damage;
  critChance?: number;
  critMul?: number;
  procChance?: number;
  attacks?: CompanionAttack[];
  /** 专属武器名（野兽利爪 / Hound 专属武器，如 Venari Claws、Stena-Zix） */
  weapon?: string;
  /** 专属武器内部名 */
  weaponInternalName?: string;
}
