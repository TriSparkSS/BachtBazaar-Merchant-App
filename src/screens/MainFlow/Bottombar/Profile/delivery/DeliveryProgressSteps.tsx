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
                  size={12}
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
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EEF2F7',
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  stepCol: { flex: 1, alignItems: 'center', gap: 4 },
  connector: {
    width: 12,
    height: 2,
    backgroundColor: '#E2E8F0',
    marginTop: 11,
    borderRadius: 1,
  },
  connectorDone: { backgroundColor: '#2F5BEA' },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotActive: { backgroundColor: '#2F5BEA' },
  dotDone: { backgroundColor: '#22C55E' },
  dotIdle: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  label: { fontSize: 9, fontWeight: '700', color: '#94A3B8', textAlign: 'center' },
  labelActive: { color: '#2F5BEA', fontWeight: '800' },
});
