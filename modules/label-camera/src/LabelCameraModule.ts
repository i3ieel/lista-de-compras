import { NativeModule, requireNativeModule } from 'expo';

declare class LabelCameraModule extends NativeModule<{}> {}

export default requireNativeModule<LabelCameraModule>('LabelCamera');
