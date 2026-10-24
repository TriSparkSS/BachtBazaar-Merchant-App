import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { deliverySteps, deliveryTheme, resolveDeliveryStepIndex } from '../../../../../helpers/deliveryTheme';

type Props = {
  status?: string;
};

const DeliveryProgressSteps = ({ status }: Props) => {
  const activeIndex = resolveDeliveryStepIndex(status);

  return (
    <View style={styles.wrap}>
      {deliverySteps.map((step, index) => {
        const isDone = index < activeIndex;
        const isActive = index === activeIndex;
        const isLast = index === deliverySteps.length - 1;

        return (
          <React.Fragment key={step.key}>
            <View style={styles.stepCol}>
              <View
                style={[
                  styles.dot,
                  isActive && styles.dotActive,
                  isDone && styles.dotDone,
                  !isActive && !isDone && styles.dotIdle,
                ]}
              >
                <MaterialCommunityIcons
                  name={(isDone ? 'check' : step.icon) as any}
                  size={isActive ? 16 : 14}
                  color={isActive || isDone ? '#fff' : deliveryTheme.textSoft}
                />
              </View>
              <Text style={[styles.label, isActive && styles.labelActive]} numberOfLines={1}>
                {step.label}
              </Text>
            </View>
            {!isLast ? (
              <View style={[styles.connector, index < activeIndex && styles.connectorDone]} />
            ) : null}
          </React.Fragment>
        );
      })}
    </View>
  );
};

export default DeliveryProgressSteps;

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: deliveryTheme.surface,
    borderRadius: deliveryTheme.cardRadius,
    borderWidth: 1,
    borderColor: deliveryTheme.border,
    paddingVertical: 16,
    paddingHorizontal: 10,
    ...deliveryTheme.shadow,
  },
  stepCol: { flex: 1, alignItems: 'center', gap: 8 },
  connector: {
    width: 16,
    height: 2,
    backgroundColor: deliveryTheme.border,
    marginTop: 15,
    borderRadius: 1,
  },
  connectorDone: { backgroundColor: deliveryTheme.success },
  dot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotActive: { backgroundColor: deliveryTheme.success, borderWidth: 3, borderColor: '#DCFCE7' },
  dotDone: { backgroundColor: deliveryTheme.successDark },
  dotIdle: { backgroundColor: '#F8FAFC', borderWidth: 1.5, borderColor: deliveryTheme.border },
  label: { fontSize: 10, fontWeight: '700', color: deliveryTheme.textSoft, textAlign: 'center' },
  labelActive: { color: deliveryTheme.successDark, fontWeight: '800' },
});
