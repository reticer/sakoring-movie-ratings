export interface MemberColorOption {
  hex: string;
  labelTh: string;
  labelEn: string;
}

export const MEMBER_COLOR_PALETTE: MemberColorOption[] = [
  { hex: '#3b82f6', labelTh: 'ฟ้า', labelEn: 'Blue' },
  { hex: '#10b981', labelTh: 'เขียวมรกต', labelEn: 'Emerald' },
  { hex: '#f59e0b', labelTh: 'ส้มทอง', labelEn: 'Amber' },
  { hex: '#ec4899', labelTh: 'ชมพู', labelEn: 'Pink' },
  { hex: '#8b5cf6', labelTh: 'ม่วง', labelEn: 'Violet' },
  { hex: '#06b6d4', labelTh: 'ฟ้าน้ำทะเล', labelEn: 'Cyan' },
  { hex: '#f97316', labelTh: 'ส้ม', labelEn: 'Orange' },
  { hex: '#84cc16', labelTh: 'เขียวมะนาว', labelEn: 'Lime' },
  { hex: '#f43f5e', labelTh: 'แดงกุหลาบ', labelEn: 'Rose' },
  { hex: '#14b8a6', labelTh: 'เขียวอมฟ้า', labelEn: 'Teal' },
];

export const getNextMemberColor = (usedColors: (string | undefined | null)[]): string => {
  const normalizedUsed = new Set(
    usedColors
      .filter((c): c is string => Boolean(c))
      .map((c) => c.toLowerCase())
  );

  for (const option of MEMBER_COLOR_PALETTE) {
    if (!normalizedUsed.has(option.hex.toLowerCase())) {
      return option.hex;
    }
  }

  // All 10 colors are used; cycle deterministically
  return MEMBER_COLOR_PALETTE[usedColors.length % MEMBER_COLOR_PALETTE.length].hex;
};

export const getPersonColor = (
  person: { id: number; color?: string | null } | undefined,
  fallbackIndex = 0
): string => {
  if (person?.color) return person.color;
  const idx = person ? Math.abs(person.id) % MEMBER_COLOR_PALETTE.length : fallbackIndex % MEMBER_COLOR_PALETTE.length;
  return MEMBER_COLOR_PALETTE[idx].hex;
};
