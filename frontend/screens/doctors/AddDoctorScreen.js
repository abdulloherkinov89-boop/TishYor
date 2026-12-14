import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { apiFetch } from '../../utils/api';
import {
  PHONE_PREFIX,
  formatUzPhone,
  parseApiError,
  toApiUzPhone,
} from '../../utils/phone';
import { ArrowLeft, CheckCircle2, Copy } from 'lucide-react-native';

const DOCTOR_ENDPOINT = '/clinics/doctors';

const COLORS = {
  background: '#F2F6F8',
  surface: '#FFFFFF',
  ink: '#0C1F2C',
  muted: '#5F7280',
  primary: '#2862ED',
  primarySoft: '#EAF0FF',
  success: '#0E8F5A',
  danger: '#C8342B',
  dangerBg: '#FCE7E5',
};

const WEEKDAYS = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

export default function AddDoctorScreen({ onClose, navigation }) {
  const insets = useSafeAreaInsets();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState(PHONE_PREFIX);
  const [experience, setExperience] = useState('');
  const [services, setServices] = useState([]);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [servicesError, setServicesError] = useState('');
  const [service, setService] = useState(null);
  const [workDays, setWorkDays] = useState([]);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState(false);
  const [createdDoctor, setCreatedDoctor] = useState(null);

  const showAlert = (title, message) => {
    if (Platform.OS !== 'web') {
      Alert.alert(title, message);
    }
  };

  const loadServices = useCallback(async (isActive = () => true) => {
    setServicesLoading(true);
    setServicesError('');
    try {
      const res = await apiFetch('/clinics/services/me');
      const data = await res.json().catch(() => []);
      if (!res.ok) {
        throw new Error(parseApiError(data?.detail, 'Xizmatlarni yuklab bo‘lmadi'));
      }
      if (isActive()) {
        const activeServices = Array.isArray(data)
          ? data.filter((item) => item && item.active)
          : [];
        setServices(activeServices);
      }
    } catch (error) {
      if (isActive()) {
        setServicesError(error?.message || 'Xizmatlarni yuklab bo‘lmadi');
      }
    } finally {
      if (isActive()) {
        setServicesLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    loadServices(() => active);
    return () => {
      active = false;
    };
  }, [loadServices]);

  const toggleDay = (day) => {
    setFormError('');
    setWorkDays((current) =>
      current.includes(day) ? current.filter((item) => item !== day) : [...current, day],
    );
  };

  const handlePhoneChange = (text) => {
    setPhone(formatUzPhone(text));
    if (formError) setFormError('');
  };

  const handlePhoneFocus = () => {
    if (!phone.startsWith('+998')) {
      setPhone(PHONE_PREFIX);
    }
  };

  const handleExperienceChange = (text) => {
    const digitsOnly = String(text || '').replace(/\D/g, '');
    setExperience(digitsOnly);
    if (formError) setFormError('');
  };

  const handleSubmit = async () => {
    setFormError('');
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const cleanPhone = toApiUzPhone(phone);

    if (!cleanFirst || !cleanLast) {
      const msg = 'Ism va familiyani kiriting.';
      setFormError(msg);
      showAlert('Xatolik', msg);
      return;
    }

    if (!cleanPhone) {
      const msg = 'Telefon raqamini to‘liq kiriting (+998 XX XXX XX XX).';
      setFormError(msg);
      showAlert('Xatolik', msg);
      return;
    }

    if (!service) {
      const msg = 'Klinikadagi xizmatlardan birini tanlang.';
      setFormError(msg);
      showAlert('Xatolik', msg);
      return;
    }

    if (workDays.length === 0) {
      const msg = 'Kamida bitta ish kunini tanlang.';
      setFormError(msg);
      showAlert('Xatolik', msg);
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch(DOCTOR_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `${cleanFirst} ${cleanLast}`,
          telefon: cleanPhone,
          service_id: Number(service.id),
          experience: experience.trim() || null,
          photo_url: null,
          work_days: workDays,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(parseApiError(data?.detail || data?.message, 'Shifokor qo‘shilmadi'));
      }
      setCreatedDoctor(data);
      setSuccess(true);
    } catch (error) {
      const msg = error?.message || 'Shifokor qo‘shilmadi';
      setFormError(msg);
      showAlert('Xatolik', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    const value = createdDoctor?.telefon || toApiUzPhone(phone) || phone;
    await Clipboard.setStringAsync(value);
    showAlert('Nusxalandi', 'Telefon raqam nusxalandi');
  };

  const goBack = () => {
    if (navigation?.canGoBack?.()) {
      navigation.goBack();
    } else if (navigation) {
      navigation.navigate('ClinicHome');
    } else {
      onClose?.();
    }
  };

  if (success && createdDoctor) {
    const formattedCreatedPhone = createdDoctor.telefon
      ? formatUzPhone(createdDoctor.telefon)
      : phone;
    const savedDays = Array.isArray(createdDoctor.work_days) && createdDoctor.work_days.length > 0
      ? createdDoctor.work_days.join(', ')
      : workDays.join(', ');

    return (
      <View style={[styles.successWrap, { paddingTop: insets.top + 32 }]}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.successIconWrap}>
          <CheckCircle2 size={64} color={COLORS.success} />
        </View>
        <View style={styles.successTextWrap}>
          <Text style={styles.successTitle}>Shifokor qo‘shildi!</Text>
          <Text style={styles.successText}>
            {createdDoctor.name} klinika jamoangizga qo‘shildi.
          </Text>
        </View>
        <View style={styles.formGroup}>
          <Text style={styles.label}>Telefon raqami</Text>
          <View style={styles.copyRow}>
            <Text style={[styles.input, styles.copyInput]}>{formattedCreatedPhone}</Text>
            <Pressable onPress={handleCopy} style={styles.copyButton}>
              <Copy size={20} color={COLORS.primary} />
            </Pressable>
          </View>
        </View>
        {!!savedDays && (
          <View style={styles.formGroup}>
            <Text style={styles.label}>Ish kunlari</Text>
            <View style={[styles.input, styles.readonlyInput]}>
              <Text style={styles.readonlyText}>{savedDays}</Text>
            </View>
          </View>
        )}
        <Pressable style={[styles.button, styles.successButton]} onPress={goBack}>
          <Text style={styles.buttonText}>Shifokorlar ro‘yxatiga qaytish</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={{
        paddingTop: insets.top + 16,
        paddingHorizontal: 18,
        paddingBottom: 32,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <StatusBar barStyle="dark-content" />
      <Pressable onPress={goBack} style={styles.backButton}>
        <ArrowLeft size={22} color={COLORS.ink} />
        <Text style={styles.backText}>Ortga</Text>
      </Pressable>

      <Text style={styles.sectionTitle}>Yangi shifokor</Text>
      <Text style={styles.sectionSubtitle}>Shifokor ma’lumotlarini kiriting.</Text>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Ism</Text>
        <TextInput
          style={styles.input}
          value={firstName}
          onChangeText={(text) => {
            setFirstName(text);
            if (formError) setFormError('');
          }}
          placeholder="Ism"
          placeholderTextColor="#94A3B8"
        />
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Familiya</Text>
        <TextInput
          style={styles.input}
          value={lastName}
          onChangeText={(text) => {
            setLastName(text);
            if (formError) setFormError('');
          }}
          placeholder="Familiya"
          placeholderTextColor="#94A3B8"
        />
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Telefon raqami</Text>
        <TextInput
          style={styles.input}
          value={phone}
          onChangeText={handlePhoneChange}
          onFocus={handlePhoneFocus}
          placeholder="+998 90 123 45 67"
          placeholderTextColor="#94A3B8"
          keyboardType="phone-pad"
          inputMode="tel"
          autoComplete="tel"
          textContentType="telephoneNumber"
          maxLength={17}
        />
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Yillik tajriba (yil)</Text>
        <TextInput
          style={styles.input}
          value={experience}
          onChangeText={handleExperienceChange}
          placeholder="Masalan: 10"
          placeholderTextColor="#94A3B8"
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={2}
        />
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Klinikadagi xizmatlar</Text>
        {servicesLoading ? (
          <View style={styles.servicesStatusRow}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.emptyText}>Xizmatlar yuklanmoqda...</Text>
          </View>
        ) : servicesError ? (
          <View style={styles.servicesErrorBox}>
            <Text style={styles.servicesErrorText}>{servicesError}</Text>
            <Pressable onPress={() => loadServices()} style={styles.retryButton}>
              <Text style={styles.retryButtonText}>Qayta yuklash</Text>
            </Pressable>
          </View>
        ) : services.length === 0 ? (
          <Text style={styles.emptyText}>Avval klinika xizmatini qo‘shing.</Text>
        ) : services.map((item) => {
          const selected = service?.id === item.id;
          return (
            <Pressable
              key={item.id}
              style={[styles.serviceSelect, selected && styles.serviceSelectActive]}
              onPress={() => {
                setService(item);
                if (formError) setFormError('');
              }}
            >
              <Text style={styles.serviceSelectText}>{item.name} - {item.price} so‘m</Text>
              {selected && <Text style={styles.selectedText}>Tanlangan</Text>}
            </Pressable>
          );
        })}
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Ish kunlari</Text>
        <View style={styles.daysRow}>
          {WEEKDAYS.map((day) => {
            const selected = workDays.includes(day);
            return (
              <Pressable
                key={day}
                style={[styles.dayButton, selected && styles.dayButtonActive]}
                onPress={() => toggleDay(day)}
              >
                <Text style={[styles.dayText, selected && styles.dayTextActive]}>{day}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {!!formError && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{formError}</Text>
        </View>
      )}

      <Pressable style={[styles.button, loading && styles.buttonDisabled]} onPress={handleSubmit} disabled={loading}>
        <Text style={styles.buttonText}>{loading ? 'Yuborilmoqda...' : 'Shifokor qo‘shish'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: COLORS.background },
  backButton: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 18 },
  backText: { color: COLORS.ink, fontSize: 16, fontWeight: '600' },
  sectionTitle: { color: COLORS.ink, fontSize: 24, fontWeight: '800', marginBottom: 4 },
  sectionSubtitle: { color: COLORS.muted, fontSize: 12.5, marginBottom: 18 },
  formGroup: { marginBottom: 16 },
  label: { color: COLORS.ink, fontSize: 14, fontWeight: '600', marginBottom: 8 },
  input: {
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    justifyContent: 'center',
    color: COLORS.ink,
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#E6EDF1',
  },
  readonlyInput: { justifyContent: 'center' },
  readonlyText: { color: COLORS.ink, fontSize: 15 },
  copyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  copyInput: { flex: 1, height: 48, paddingVertical: 13 },
  copyButton: { width: 48, height: 48, borderRadius: 12, backgroundColor: COLORS.primarySoft, alignItems: 'center', justifyContent: 'center' },
  serviceSelect: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E6EDF1',
    marginBottom: 8,
  },
  serviceSelectActive: { borderColor: COLORS.primary, borderWidth: 2 },
  serviceSelectText: { flex: 1, color: COLORS.ink, fontSize: 14 },
  selectedText: { color: COLORS.primary, fontWeight: '700' },
  emptyText: { color: COLORS.muted, fontSize: 13 },
  servicesStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  servicesErrorBox: {
    borderRadius: 12,
    backgroundColor: COLORS.dangerBg,
    padding: 12,
    gap: 8,
  },
  servicesErrorText: { color: COLORS.danger, fontSize: 13, fontWeight: '600' },
  retryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
  },
  retryButtonText: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
  daysRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dayButton: { minWidth: 46, height: 38, borderRadius: 9, backgroundColor: COLORS.primarySoft, alignItems: 'center', justifyContent: 'center' },
  dayButtonActive: { backgroundColor: COLORS.primary },
  dayText: { color: COLORS.primary, fontWeight: '700' },
  dayTextActive: { color: '#FFFFFF' },
  errorBox: {
    borderRadius: 12,
    backgroundColor: COLORS.dangerBg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
  },
  errorText: { color: COLORS.danger, fontSize: 13, fontWeight: '600' },
  button: { minHeight: 52, borderRadius: 15, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  successWrap: { flex: 1, backgroundColor: COLORS.background, paddingHorizontal: 18 },
  successIconWrap: { alignItems: 'center', marginBottom: 24 },
  successTextWrap: { alignItems: 'center', marginBottom: 32 },
  successTitle: { color: COLORS.ink, fontSize: 20, fontWeight: '800' },
  successText: { color: COLORS.muted, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  successButton: { marginTop: 24 },
});