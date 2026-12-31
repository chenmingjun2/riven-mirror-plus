// 由 tools/sync-bounty-rewards.mjs 自动生成，数据来自 WFCD warframe-drop-data（官方掉落表解析）。
// 不要手改本文件；更新掉落表后运行：bun tools/sync-bounty-rewards.mjs
export interface BountyRewardTier {
  levels: number[];
  /** rotation -> 奖励名称（已去重） */
  rotations: Record<string, string[]>;
}

export const BOUNTY_REWARDS: {
  zariman: BountyRewardTier[];
  entratiLab: BountyRewardTier[];
  hex: BountyRewardTier[];
} = {
  "zariman": [
    {
      "levels": [
        50,
        55
      ],
      "rotations": {
        "C": [
          "15,000 Credits",
          "500 Endo",
          "Voidplume Down",
          "30,000 Credits",
          "750 Endo",
          "Aya",
          "Gyre Neuroptics Blueprint",
          "Entrati Lanthorn"
        ]
      }
    },
    {
      "levels": [
        60,
        65
      ],
      "rotations": {
        "C": [
          "1000 Endo",
          "Ayatan Amber Star",
          "Voidplume Vane",
          "1500 Endo",
          "5X Voidgel Orb",
          "Aya",
          "Gyre Chassis Blueprint",
          "3X Entrati Lanthorn"
        ]
      }
    },
    {
      "levels": [
        70,
        75
      ],
      "rotations": {
        "C": [
          "2000 Endo",
          "Greater Zenurik Lens",
          "Greater Madurai Lens",
          "Voidplume Crest",
          "3000 Endo",
          "3X Entrati Lanthorn",
          "Aya",
          "Gyre Systems Blueprint",
          "Alternox Blueprint"
        ]
      }
    },
    {
      "levels": [
        90,
        95
      ],
      "rotations": {
        "C": [
          "3000 Endo",
          "Greater Unairu Lens",
          "Greater Vazarin Lens",
          "Greater Naramon Lens",
          "4000 Endo",
          "15X Thrax Plasm",
          "Aya",
          "Gyre Blueprint",
          "Hespar Blueprint"
        ]
      }
    },
    {
      "levels": [
        110,
        115
      ],
      "rotations": {
        "C": [
          "3000 Endo",
          "Greater Unairu Lens",
          "Greater Vazarin Lens",
          "Greater Naramon Lens",
          "4000 Endo",
          "15X Thrax Plasm",
          "Aya",
          "Gyre Blueprint",
          "Aeolak Blueprint"
        ]
      }
    }
  ],
  "entratiLab": [
    {
      "levels": [
        55,
        60
      ],
      "rotations": {
        "C": [
          "15,000 Credits",
          "500 Endo",
          "Shrill Voca",
          "30,000 Credits",
          "750 Endo",
          "Aya",
          "Qorvex Neuroptics Blueprint",
          "Mandonel Blueprint"
        ]
      }
    },
    {
      "levels": [
        65,
        70
      ],
      "rotations": {
        "C": [
          "1000 Endo",
          "Ayatan Amber Star",
          "Shrill Voca",
          "1500 Endo",
          "150X Entrati Obols",
          "Aya",
          "Qorvex Chassis Blueprint",
          "Mandonel Blueprint"
        ]
      }
    },
    {
      "levels": [
        75,
        80
      ],
      "rotations": {
        "C": [
          "2000 Endo",
          "Greater Zenurik Lens",
          "Greater Madurai Lens",
          "Bellow Voca",
          "3000 Endo",
          "15X Necracoil",
          "Aya",
          "Qorvex Systems Blueprint",
          "Mandonel Blueprint"
        ]
      }
    },
    {
      "levels": [
        95,
        100
      ],
      "rotations": {
        "C": [
          "3000 Endo",
          "Greater Unairu Lens",
          "Greater Vazarin Lens",
          "Bellow Voca",
          "4000 Endo",
          "15X Stela",
          "Aya",
          "Mandonel Blueprint"
        ]
      }
    },
    {
      "levels": [
        115,
        120
      ],
      "rotations": {
        "C": [
          "3000 Endo",
          "Greater Unairu Lens",
          "Greater Naramon Lens",
          "Echo Voca",
          "4000 Endo",
          "15X Stela",
          "Aya",
          "Mandonel Blueprint"
        ]
      }
    }
  ],
  "hex": [
    {
      "levels": [
        55,
        60
      ],
      "rotations": {
        "C": [
          "600 Endo",
          "20X Efervon Sample",
          "The Countessa Comic",
          "900 Endo",
          "20X Höllvanian Pitchweave Fragment",
          "Aya",
          "Cyte-09 Chassis Blueprint",
          "Experimental Arc-Relay"
        ]
      }
    },
    {
      "levels": [
        65,
        70
      ],
      "rotations": {
        "C": [
          "1200 Endo",
          "30X Höllvanian Pitchweave Fragment",
          "On-Lyne Cd",
          "1500 Endo",
          "3X Techrot Chitin",
          "Aya",
          "Cyte-09 Neuroptics Blueprint",
          "Techrot Motherboard"
        ]
      }
    },
    {
      "levels": [
        75,
        80
      ],
      "rotations": {
        "C": [
          "1800 Endo",
          "Greater Zenurik Lens",
          "Greater Madurai Lens",
          "Chuggin' Along Sixpack",
          "2100 Endo",
          "Aya",
          "Cyte-09 Systems Blueprint",
          "4X Techrot Motherboard"
        ]
      }
    },
    {
      "levels": [
        85,
        90
      ],
      "rotations": {
        "C": [
          "2400 Endo",
          "Greater Unairu Lens",
          "Greater Vazarin Lens",
          "Greater Naramon Lens",
          "Mood Crystal",
          "2700 Endo",
          "6X Experimental Arc-Relay",
          "Aya",
          "Vesper 77 Blueprint"
        ]
      }
    },
    {
      "levels": [
        95,
        100
      ],
      "rotations": {
        "C": [
          "3300 Endo",
          "Greater Unairu Lens",
          "Greater Vazarin Lens",
          "Greater Naramon Lens",
          "Cheddar Crowns Cereal",
          "4200 Endo",
          "6X Techrot Chitin",
          "Aya",
          "Reconifex Blueprint"
        ]
      }
    },
    {
      "levels": [
        105,
        110
      ],
      "rotations": {
        "C": [
          "3300 Endo",
          "50X Efervon Sample",
          "50X Höllvanian Pitchweave Fragment",
          "4200 Endo",
          "10X Techrot Chitin",
          "10X Experimental Arc-Relay",
          "8X Techrot Motherboard",
          "Aya",
          "Big Bytes Pizza"
        ]
      }
    },
    {
      "levels": [
        115,
        120
      ],
      "rotations": {
        "C": [
          "Byteryte",
          "Worm Away",
          "Trojan Tracker",
          "Keep-Clean",
          "Drive-Duster",
          "Soft Safe",
          "Anti-V",
          "Computer Cop"
        ]
      }
    }
  ]
};

export const DEEPMINES_REWARDS: {
  critterLiberation: string[];
  corporateRestructuring: string[];
  weedTheGarden: string[];
} = {
  "critterLiberation": [
    "11X Fergolyte",
    "12X Fergolyte",
    "13X Fergolyte",
    "14X Fergolyte",
    "15X Fergolyte",
    "10,000 Credits Cache",
    "1000 Endo",
    "20X Mytocardia Spore",
    "Primary Frostbite",
    "Primary Blight",
    "Conjunction Voltage",
    "Secondary Encumber",
    "Secondary Fortifier",
    "Nokko Chassis Blueprint",
    "Arbucep Receiver Blueprint",
    "3X 5,000 Credits Cache",
    "2000 Endo",
    "Nokko Blueprint",
    "Arbucep Blueprint",
    "Archgun Arcane Adapter"
  ],
  "corporateRestructuring": [
    "11X Fergolyte",
    "12X Fergolyte",
    "13X Fergolyte",
    "14X Fergolyte",
    "15X Fergolyte",
    "10,000 Credits Cache",
    "1000 Endo",
    "20X Thermal Sludge",
    "Primary Frostbite",
    "Primary Blight",
    "Conjunction Voltage",
    "Secondary Encumber",
    "Secondary Fortifier",
    "Nokko Systems Blueprint",
    "Arbucep Barrel Blueprint",
    "3X 5,000 Credits Cache",
    "2000 Endo",
    "Nokko Blueprint",
    "Arbucep Blueprint",
    "Archgun Arcane Adapter"
  ],
  "weedTheGarden": [
    "11X Fergolyte",
    "12X Fergolyte",
    "13X Fergolyte",
    "14X Fergolyte",
    "15X Fergolyte",
    "10,000 Credits Cache",
    "1000 Endo",
    "20X Gorgaricus Spore",
    "Primary Frostbite",
    "Primary Blight",
    "Conjunction Voltage",
    "Secondary Encumber",
    "Secondary Fortifier",
    "Nokko Neuroptics Blueprint",
    "Arbucep Stock Blueprint",
    "3X 5,000 Credits Cache",
    "2000 Endo",
    "Nokko Blueprint",
    "Arbucep Blueprint",
    "Archgun Arcane Adapter"
  ]
};
