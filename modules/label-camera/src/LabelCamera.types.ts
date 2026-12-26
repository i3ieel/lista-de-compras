import type { StyleProp, ViewStyle } from 'react-native';

export type LabelCameraViewProps = {
  /** Liga/desliga a câmera e a análise dos quadros. */
  active?: boolean;
  torch?: boolean;
  /** Intervalo mínimo entre análises de quadro (ms). */
  intervalMs?: number;
  /** Texto lido de um quadro da prévia (sem foto, sem clarão). */
  onText?: (event: { nativeEvent: { text: string } }) => void;
  onError?: (event: { nativeEvent: { message: string } }) => void;
  onReady?: () => void;
  style?: StyleProp<ViewStyle>;
};
