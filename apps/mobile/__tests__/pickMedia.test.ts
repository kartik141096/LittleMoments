import type * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

const mockFileSizeOf = jest.fn<number, [string]>();
jest.mock('@/features/media/fileInfo', () => ({ fileSizeOf: (uri: string) => mockFileSizeOf(uri) }));

// eslint-disable-next-line import/first -- the mock above must be registered first
import { assetToLocalFile } from '@/features/media/pickMedia';

const asset = (over: Partial<ImagePicker.ImagePickerAsset>): ImagePicker.ImagePickerAsset =>
  ({ uri: 'file:///cache/photo.jpg', type: 'image', mimeType: 'image/jpeg', width: 4000, height: 3000, ...over }) as ImagePicker.ImagePickerAsset;

describe('assetToLocalFile size (native)', () => {
  const originalOS = Platform.OS;
  beforeAll(() => { Platform.OS = 'android'; });
  afterAll(() => { Platform.OS = originalOS; });
  beforeEach(() => mockFileSizeOf.mockReset());

  it('uses the size of the file on disk, not the camera-reported size, so the signed upload matches', () => {
    // Android camera: fileSize describes the original capture; the saved copy was re-compressed.
    mockFileSizeOf.mockReturnValue(2_345_678);
    const { file } = assetToLocalFile(asset({ fileSize: 3_900_000 }));
    expect(file?.sizeBytes).toBe(2_345_678);
  });

  it('falls back to the picker-reported size when the file cannot be measured', () => {
    mockFileSizeOf.mockReturnValue(0);
    const { file } = assetToLocalFile(asset({ fileSize: 1_234 }));
    expect(file?.sizeBytes).toBe(1_234);
  });
});
