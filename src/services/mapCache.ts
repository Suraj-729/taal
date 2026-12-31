import { OfflineManager } from '@maplibre/maplibre-react-native';

/** Street tiles kept on the phone show which areas were looked at, so they go with the rest. */
export const clearMapCache = (): Promise<void> => OfflineManager.clearAmbientCache();
