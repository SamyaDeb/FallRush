// Colours only, no 3D: the page needs them before the 3D has loaded.
export interface Theme { a: string; b: string; far: string; ring: string; top: string; side: string; rim: string }
/** The lobby's colours at each rank. */
export const COATS: Theme[] = [
  { a: '#D98552', b: '#B85F36', far: '#FFD9B0', ring: '#FFE9D2', top: '#FFF6EC', side: '#7A3A22', rim: '#E0A178' },
  { a: '#6C90C4', b: '#4A6CA6', far: '#D3E4F8', ring: '#EAF3FF', top: '#F6FAFF', side: '#2C4470', rim: '#DCE6F4' },
  { a: '#F7B02C', b: '#E38C14', far: '#FFEBAA', ring: '#FFF5D2', top: '#FFFAEC', side: '#96500C', rim: '#FFD21F' },
  { a: '#27B7AC', b: '#128D8A', far: '#BDF5EA', ring: '#DFFFF8', top: '#F1FFFC', side: '#0B5A60', rim: '#B8F5EC' },
  { a: '#6674FF', b: '#434ADC', far: '#CAD1FF', ring: '#E6E9FF', top: '#F5F6FF', side: '#2A2A9C', rim: '#C9D0FF' },
  { a: '#F0525A', b: '#C72C49', far: '#FFD0B4', ring: '#FFE7D8', top: '#FFF6F0', side: '#7E1433', rim: '#FFB83A' },
  { a: '#8646EA', b: '#5E22BE', far: '#FFDF9C', ring: '#FFF0C4', top: '#FFF9EA', side: '#3A0E7E', rim: '#FFC94A' },
];
