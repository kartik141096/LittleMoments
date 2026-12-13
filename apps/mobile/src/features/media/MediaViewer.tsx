import type { MediaAssetDto } from '@little-moments/shared';
import { Image } from 'expo-image';
import { useState } from 'react';
import { FlatList, Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from '@/components/IconButton';
import { MediaThumb } from '@/components/MediaThumb';
import { Text } from '@/components/Text';
import { colors, spacing } from '@/theme';
import { VideoPlayer } from './VideoPlayer';

/** Full-screen, swipeable viewer for a memory's photos and videos. */
export function MediaViewer({
  items,
  initialIndex,
  visible,
  onClose,
  onSave,
}: {
  items: MediaAssetDto[];
  initialIndex: number;
  visible: boolean;
  onClose: () => void;
  onSave?: (asset: MediaAssetDto) => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(initialIndex);
  if (!visible) return null;
  const current = items[index];

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <View style={styles.root}>
        <FlatList
          data={items}
          keyExtractor={(a) => a.id}
          horizontal
          pagingEnabled
          initialScrollIndex={initialIndex}
          getItemLayout={(_d, i) => ({ length: width, offset: width * i, index: i })}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item, index: i }) => (
            <View style={[styles.page, { width, height }]}>
              {item.kind === 'VIDEO' && item.url && item.status !== 'PENDING' ? (
                i === index ? (
                  <VideoPlayer url={item.url} style={styles.video} />
                ) : (
                  <MediaThumb asset={item} style={{ width, height: Math.min(width, height * 0.85) }} radius={0} />
                )
              ) : item.kind === 'PHOTO' && (item.status === 'READY' ? item.url : item.thumbnailUrl ?? item.url) ? (
                <Image
                  source={{
                    uri: (item.status === 'READY' ? item.url : item.thumbnailUrl ?? item.url) as string,
                    cacheKey: `${item.id}:${item.status === 'READY' ? 'orig' : 'thumb'}`,
                  }}
                  placeholder={item.thumbnailUrl ? { uri: item.thumbnailUrl, cacheKey: `${item.id}:thumb` } : undefined}
                  style={{ width, height }}
                  contentFit="contain"
                  transition={200}
                  accessibilityLabel={`Photo ${i + 1} of ${items.length}`}
                />
              ) : (
                <MediaThumb asset={item} style={{ width, height: Math.min(width, height * 0.85) }} radius={0} />
              )}
            </View>
          )}
        />
        <View style={[styles.bar, { paddingTop: insets.top + spacing.xs }]}>
          <IconButton icon="x" label="Close viewer" color="white" onPress={onClose} />
          <Text variant="callout" color="white">
            {index + 1} of {items.length}
          </Text>
          {onSave && current ? (
            <IconButton icon="download" label="Save or share" color="white" onPress={() => onSave(current)} />
          ) : (
            <View style={styles.spacer} />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  page: { alignItems: 'center', justifyContent: 'center' },
  video: { width: '100%', aspectRatio: undefined, flex: 1 },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    backgroundColor: colors.inkOverlay,
    paddingBottom: spacing.xs,
  },
  spacer: { width: 44 },
});
