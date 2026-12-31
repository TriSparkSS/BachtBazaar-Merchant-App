import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../helpers/styles';
import { useCatalogWording } from '../helpers/useCatalogWording';
import { HOME_TOUR_STEPS, HomeTourStepId } from '../config/homeTourConfig';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const TOOLTIP_MAX_WIDTH = Math.min(268, SCREEN_WIDTH - 28);
const TOOLTIP_FALLBACK_HEIGHT = 112;
const HOLE_PADDING = 4;
const CARET_SIZE = 10;
const TOOLTIP_GAP = 12;
const SCROLL_SETTLE_MS = 450;

export type TourTargetRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type AnchorRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type TooltipLayout = {
  top: number;
  left: number;
  width: number;
  caretEdge: 'top' | 'bottom' | 'none';
  caretLeft: number;
};

type Props = {
  visible: boolean;
  stepIndex: number;
  scrollRef?: React.RefObject<ScrollView | null>;
  targetRefs: Partial<Record<HomeTourStepId, React.RefObject<View | null>>>;
  fixedTargets?: Partial<Record<HomeTourStepId, TourTargetRect>>;
  headerHeight?: number;
  reservedBottomHeight?: number;
  onStepChange: (index: number) => void;
  onComplete: () => void;
  onSkip: () => void;
};

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const measureRefInWindow = (ref: React.RefObject<View | null>): Promise<TourTargetRect | null> =>
  new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!ref.current) {
          resolve(null);
          return;
        }
        ref.current.measureInWindow((x, y, width, height) => {
          if (width > 0 && height > 0) {
            resolve({ x, y, width, height });
          } else {
            resolve(null);
          }
        });
      });
    });
  });

const computeTooltipLayout = (
  anchor: AnchorRect | null,
  tooltipHeight: number,
  insetsTop: number,
  reservedBottom: number,
  isCenterStep: boolean,
): TooltipLayout => {
  const width = TOOLTIP_MAX_WIDTH;

  if (isCenterStep || !anchor) {
    const top = Math.max((SCREEN_HEIGHT - tooltipHeight) / 2 - 24, insetsTop + 24);
    return {
      top,
      left: (SCREEN_WIDTH - width) / 2,
      width,
      caretEdge: 'none',
      caretLeft: width / 2 - CARET_SIZE,
    };
  }

  const anchorCenterX = anchor.x + anchor.width / 2;
  const anchorTop = anchor.y;
  const anchorBottom = anchor.y + anchor.height;
  const minTop = insetsTop + 10;
  const maxBottom = SCREEN_HEIGHT - reservedBottom - 10;
  const bubbleHeight = tooltipHeight + CARET_SIZE;
  const needHeight = bubbleHeight + TOOLTIP_GAP;

  const spaceAbove = anchorTop - minTop;
  const spaceBelow = maxBottom - anchorBottom;

  let placeAbove = false;
  if (spaceBelow >= needHeight && spaceAbove >= needHeight) {
    placeAbove = anchorBottom > SCREEN_HEIGHT * 0.52;
  } else if (spaceBelow >= needHeight) {
    placeAbove = false;
  } else if (spaceAbove >= needHeight) {
    placeAbove = true;
  } else {
    placeAbove = spaceAbove > spaceBelow;
  }

  let top = placeAbove
    ? anchorTop - TOOLTIP_GAP - bubbleHeight
    : anchorBottom + TOOLTIP_GAP + CARET_SIZE;

  top = Math.max(minTop, Math.min(top, maxBottom - tooltipHeight - CARET_SIZE));

  let left = anchorCenterX - width / 2;
  left = Math.min(Math.max(left, 12), SCREEN_WIDTH - width - 12);

  const caretLeft = Math.min(Math.max(anchorCenterX - left - CARET_SIZE, 16), width - 32);

  return {
    top,
    left,
    width,
    caretEdge: placeAbove ? 'bottom' : 'top',
    caretLeft,
  };
};

const buildAnchor = (targetRect: TourTargetRect, insetsTop: number): AnchorRect => {
  const isCompact = targetRect.width <= 72 && targetRect.height <= 72;
  const pad = isCompact ? 3 : HOLE_PADDING;

  return {
    x: Math.max(targetRect.x - pad, 8),
    y: Math.max(targetRect.y - pad, insetsTop + 6),
    width: Math.min(targetRect.width + pad * 2, SCREEN_WIDTH - 16),
    height: targetRect.height + pad * 2,
  };
};

const TourCaret = ({ edge, left }: { edge: 'top' | 'bottom'; left: number }) => (
  <View style={[edge === 'top' ? styles.caretTop : styles.caretBottom, { left }]} />
);

const HomeFeatureTour = ({
  visible,
  stepIndex,
  scrollRef,
  targetRefs,
  fixedTargets,
  headerHeight = 56,
  reservedBottomHeight = 72,
  onStepChange,
  onComplete,
  onSkip,
}: Props) => {
  const insets = useSafeAreaInsets();
  const { w } = useCatalogWording();
  const [targetRect, setTargetRect] = useState<TourTargetRect | null>(null);
  const [tooltipHeight, setTooltipHeight] = useState(TOOLTIP_FALLBACK_HEIGHT);
  const [isPositioned, setIsPositioned] = useState(false);
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardTranslate = useRef(new Animated.Value(8)).current;

  const step = HOME_TOUR_STEPS[stepIndex] ?? HOME_TOUR_STEPS[0];
  const isCenterStep = step.placement === 'center';
  const isLastStep = stepIndex >= HOME_TOUR_STEPS.length - 1;
  const reservedBottom = reservedBottomHeight;

  const scrollToTarget = useCallback(async () => {
    if (isCenterStep || step.id === 'bottomNav' || !scrollRef?.current) {
      return;
    }

    const ref = targetRefs[step.id];
    if (!ref?.current) {
      return;
    }

    await new Promise<void>((resolve) => {
      ref.current?.measureLayout(
        scrollRef.current as any,
        (_x, y, _w, h) => {
          const visibleHeight = SCREEN_HEIGHT - headerHeight - insets.top - reservedBottom;
          const targetAnchor = visibleHeight * 0.34;
          const scrollY = Math.max(y + h / 2 - targetAnchor - headerHeight, 0);
          scrollRef.current?.scrollTo({ y: scrollY, animated: true });
          resolve();
        },
        () => resolve(),
      );
    });
  }, [
    headerHeight,
    insets.top,
    isCenterStep,
    reservedBottom,
    scrollRef,
    step.id,
    targetRefs,
  ]);

  const measureTarget = useCallback(async () => {
    if (!visible || isCenterStep) {
      setTargetRect(null);
      return;
    }

    const fixed = fixedTargets?.[step.id];
    if (fixed) {
      setTargetRect(fixed);
      return;
    }

    const ref = targetRefs[step.id];
    if (!ref) {
      setTargetRect(null);
      return;
    }

    const rect = await measureRefInWindow(ref);
    setTargetRect(rect);
  }, [fixedTargets, isCenterStep, step.id, targetRefs, visible]);

  useEffect(() => {
    if (!visible) {
      setIsPositioned(false);
      return undefined;
    }

    let cancelled = false;

    const run = async () => {
      setIsPositioned(false);
      setTargetRect(null);
      setTooltipHeight(TOOLTIP_FALLBACK_HEIGHT);

      await scrollToTarget();
      await delay(SCROLL_SETTLE_MS);
      if (cancelled) return;

      await measureTarget();
      await delay(60);
      if (cancelled) return;

      await measureTarget();
      if (!cancelled) {
        setIsPositioned(true);
      }
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [visible, stepIndex, measureTarget, scrollToTarget]);

  useEffect(() => {
    if (!visible || !isPositioned) return undefined;

    cardOpacity.setValue(0);
    cardTranslate.setValue(8);
    Animated.parallel([
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(cardTranslate, {
        toValue: 0,
        friction: 8,
        tension: 90,
        useNativeDriver: true,
      }),
    ]).start();

    return undefined;
  }, [visible, stepIndex, isPositioned, cardOpacity, cardTranslate]);

  const anchor = useMemo(() => {
    if (!targetRect) return null;
    return buildAnchor(targetRect, insets.top);
  }, [insets.top, targetRect]);

  const tooltipLayout = useMemo(
    () => computeTooltipLayout(anchor, tooltipHeight, insets.top, reservedBottom, isCenterStep),
    [anchor, tooltipHeight, insets.top, reservedBottom, isCenterStep],
  );

  const handleTooltipLayout = useCallback((height: number) => {
    if (height > 0 && Math.abs(height - tooltipHeight) > 2) {
      setTooltipHeight(height);
    }
  }, [tooltipHeight]);

  const handleNext = () => {
    if (isLastStep) {
      onComplete();
      return;
    }
    onStepChange(stepIndex + 1);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onSkip}
    >
      <View style={styles.root} pointerEvents="box-none">
        <Animated.View
          pointerEvents="auto"
          style={[
            styles.tooltipWrap,
            {
              top: tooltipLayout.top,
              left: tooltipLayout.left,
              width: tooltipLayout.width,
              opacity: isPositioned ? cardOpacity : 0,
              transform: [{ translateY: cardTranslate }],
            },
          ]}
        >
          {tooltipLayout.caretEdge === 'top' ? (
            <TourCaret edge="top" left={tooltipLayout.caretLeft} />
          ) : null}

          <View
            style={styles.tooltipCard}
            onLayout={(event) => handleTooltipLayout(event.nativeEvent.layout.height)}
          >
            <View style={styles.tooltipTopRow}>
              <Text style={styles.stepCounter}>
                {stepIndex + 1}/{HOME_TOUR_STEPS.length}
              </Text>
              <TouchableOpacity onPress={onSkip} hitSlop={8}>
                <Text style={styles.skipText}>Skip</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.title}>{step.title}</Text>
            <Text style={styles.description}>{w(step.description)}</Text>

            <TouchableOpacity style={styles.actionBtn} onPress={handleNext} activeOpacity={0.88}>
              <Text style={styles.actionText}>{isLastStep ? 'Got it' : 'Next'}</Text>
            </TouchableOpacity>
          </View>

          {tooltipLayout.caretEdge === 'bottom' ? (
            <TourCaret edge="bottom" left={tooltipLayout.caretLeft} />
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
};

export default HomeFeatureTour;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  tooltipWrap: {
    position: 'absolute',
  },
  tooltipCard: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 14,
    elevation: 10,
  },
  tooltipTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  stepCounter: {
    fontSize: 10,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.78)',
    letterSpacing: 0.3,
  },
  skipText: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.88)',
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  description: {
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.94)',
    fontWeight: '500',
  },
  actionBtn: {
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingVertical: 2,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
    textDecorationLine: 'underline',
  },
  caretTop: {
    position: 'absolute',
    top: -CARET_SIZE,
    width: 0,
    height: 0,
    borderLeftWidth: CARET_SIZE,
    borderRightWidth: CARET_SIZE,
    borderBottomWidth: CARET_SIZE,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: colors.primary,
  },
  caretBottom: {
    position: 'absolute',
    bottom: -CARET_SIZE,
    width: 0,
    height: 0,
    borderLeftWidth: CARET_SIZE,
    borderRightWidth: CARET_SIZE,
    borderTopWidth: CARET_SIZE,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: colors.primary,
  },
});
