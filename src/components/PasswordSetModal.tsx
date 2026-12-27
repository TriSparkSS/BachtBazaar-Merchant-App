import React from 'react';
import { StyleSheet, Text, View, Modal, TouchableOpacity, Dimensions, Image, Platform } from 'react-native';
import { colors } from '../helpers/styles';
import lock from '../assets/icons/lock.png';

const { width } = Dimensions.get('window');

interface PasswordSetModalProps {
    visible: boolean;
    onGoToDashboard: () => void;
    /** Required on Android for correct Modal behavior (hardware back). */
    onRequestClose?: () => void;
}

const PasswordSetModal: React.FC<PasswordSetModalProps> = ({
    visible,
    onGoToDashboard,
    onRequestClose,
}) => {
    return (
        <Modal
            transparent
            visible={visible}
            animationType="fade"
            onRequestClose={onRequestClose ?? onGoToDashboard}
            presentationStyle={Platform.OS === 'ios' ? 'overFullScreen' : undefined}
            statusBarTranslucent={Platform.OS === 'android'}
        >
            <View style={styles.overlay}>
                <View style={styles.modalCard}>
                    <View style={styles.iconContainer}>
                        <Image source={lock} style={styles.lockIcon} />
                    </View>

                    <Text style={styles.title}>Password Set Successfully!</Text>
                    <Text style={styles.subtitle}>
                        Your account is now secure. You can use your new password to log in.
                    </Text>

                    <TouchableOpacity style={styles.primaryButton} onPress={onGoToDashboard}>
                        <Text style={styles.primaryButtonText}>Continue</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );
};

export default PasswordSetModal;

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalCard: {
        width: width * 0.85,
        backgroundColor: colors.white,
        borderRadius: 24,
        padding: 24,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.2,
        shadowRadius: 20,
        elevation: 15,
    },
    iconContainer: {
        marginBottom: 20,
        height: 100,
        justifyContent: 'center',
        alignItems: 'center',
    },
    lockIcon: {
        width: 80,
        height: 80,
        resizeMode: 'contain',
    },
    title: {
        fontSize: 22,
        fontWeight: 'bold',
        color: colors.black,
        marginBottom: 12,
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 15,
        color: colors.lightGray,
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 30,
    },
    primaryButton: {
        backgroundColor: colors.primary,
        borderRadius: 30,
        height: 56,
        width: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
        shadowColor: '#2563EB',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    primaryButtonText: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.white,
    },
});
