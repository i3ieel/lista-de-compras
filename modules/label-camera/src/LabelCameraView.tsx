import { requireNativeView } from 'expo';
import * as React from 'react';

import { LabelCameraViewProps } from './LabelCamera.types';

const NativeView: React.ComponentType<LabelCameraViewProps> = requireNativeView('LabelCamera');

export default function LabelCameraView(props: LabelCameraViewProps) {
  return <NativeView {...props} />;
}
