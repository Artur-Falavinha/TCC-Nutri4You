import { useEffect, useState, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

/** Mantém o conteúdo durante o recolhimento e anima sua altura real, inclusive no web. */
export function ExpandableDetails({ expanded, nativeID, children }: PropsWithChildren<{
  expanded: boolean;
  nativeID: string;
}>) {
  const [progress] = useState(() => new Animated.Value(0));
  const [height, setHeight] = useState(0);
  const [present, setPresent] = useState(expanded);
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    const update = (value: boolean) => { if (active) setReduceMotion(value); };
    void AccessibilityInfo.isReduceMotionEnabled().then(update, () => update(true));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    return () => { active = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    if (reduceMotion === null || (expanded && !height)) return;
    const animation = Animated.timing(progress, {
      toValue: expanded ? 1 : 0,
      duration: reduceMotion ? 0 : 220,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false
    });
    animation.start(({ finished }) => {
      if (finished && !expanded) setPresent(false);
    });
    return () => animation.stop();
  }, [expanded, height, progress, reduceMotion]);

  if (!expanded && !present) return null;
  return (
    <Animated.View
      nativeID={nativeID}
      style={{ overflow: 'hidden', height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, height] }), opacity: progress }}
      pointerEvents={expanded ? 'auto' : 'none'}
      aria-hidden={!expanded}
      accessibilityElementsHidden={!expanded}
      importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
    >
      <View style={styles.content} onLayout={event => {
        setHeight(event.nativeEvent.layout.height);
        if (expanded) setPresent(true);
      }}>
        {children}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({ content: { position: 'absolute', top: 0, left: 0, right: 0 } });
