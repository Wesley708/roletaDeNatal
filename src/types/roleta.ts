export interface WheelSlice {
  id: string;
  label: string;
  color: string;
  textColor: string;
}

export const FESTIVE_PALETTE: Array<{ bg: string; text: string }> = [
  { bg: '#b91c22', text: '#fff8ec' },
  { bg: '#0c6e37', text: '#fff8ec' },
  { bg: '#e8dec8', text: '#1a120e' },
  { bg: '#961218', text: '#fff8ec' },
  { bg: '#0e592f', text: '#fff8ec' },
  { bg: '#dfd3bc', text: '#1a120e' },
];

export const DEFAULT_WHEEL_SLICES: WheelSlice[] = [
  {
    id: 'item-1',
    label: "Cantar 'Então é Natal' 🎤",
    color: '#b91c22',
    textColor: '#fff8ec',
  },
  {
    id: 'item-2',
    label: 'Imitar Papai Noel (Ho-Ho-Ho) 🎅',
    color: '#0c6e37',
    textColor: '#fff8ec',
  },
  {
    id: 'item-3',
    label: 'Dançar como uma Rena 🦌',
    color: '#e8dec8',
    textColor: '#1a120e',
  },
  {
    id: 'item-4',
    label: 'Contar uma piada de tiozão 😂',
    color: '#961218',
    textColor: '#fff8ec',
  },
  {
    id: 'item-6',
    label: 'Fazer 3 desejos para o Ano Novo ✨',
    color: '#dfd3bc',
    textColor: '#1a120e',
  },
  {
    id: 'item-7',
    label: 'Pose de Árvore de Natal 🎄',
    color: '#b91c22',
    textColor: '#fff8ec',
  },
  {
    id: 'item-8',
    label: 'Abraçar quem está à direita 🤗',
    color: '#0c6e37',
    textColor: '#fff8ec',
  },
];
