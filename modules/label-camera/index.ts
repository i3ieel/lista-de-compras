// Re-export the native module. On web, it will be resolved to LabelCameraModule.web.ts
// and on native platforms to LabelCameraModule.ts
export { default } from './src/LabelCameraModule';
export { default as LabelCameraView } from './src/LabelCameraView';
export * from './src/LabelCamera.types';
