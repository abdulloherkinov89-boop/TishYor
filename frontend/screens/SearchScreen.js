import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  StyleSheet,
  StatusBar,
  Keyboard,
} from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiFetch } from '../utils/api';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Search,
  X,
  Star,
  MapPin,
  ArrowUpLeft,
  Sparkles,
  Plus,
  ShieldCheck,
  Smile,
} from 'lucide-react-native';

const BLUE = '#0083CA';
const RECENT_KEY = 'recent_searches';
const MAX_RECENT = 6;

const POPULAR_SERVICES = [
  { name: 'Tish tozalash', icon: Sparkles },
  { name: 'Implant', icon: Plus },
  { name: 'Plomba', icon: ShieldCheck },
  { name: 'Ortodont', icon: Smile },
];

// Qidiruvni bir xil qilish uchun (katta-kichik harf, apostrof turlari)
const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[’‘ʻʼ`´]/g, "'")
    .trim();

// Klinikaning qidiriladigan matnini yig'ish
const buildHaystack = (clinic) => {
  const extra = [];
  [clinic.services, clinic.specialties].forEach((list) => {
    if (Array.isArray(list)) {
      list.forEach((item) => {
        if (typeof item === 'string') extra.push(item);
        else if (item) extra.push(item.name || item.title || '');
      });
    }
  });
  return norm([clinic.name, clinic.address, ...extra].join(' '));
};

// ======================================
// NATIJA KARTOCHKASI
// ======================================

function ResultCard({ clinic, onPress }) {
  const gradientStart = clinic.gradient_start || '#43BCEB';
  const gradientEnd = clinic.gradient_end || '#0083CA';
  const hasRating =
    clinic.rating != null && !isNaN(Number(clinic.rating)) && Number(clinic.rating) > 0;
  const isOpen = clinic.is_open !== false;

  return (
    <TouchableOpacity activeOpacity={0.8} style={styles.resultCard} onPress={onPress}>
      <View style={styles.logoContainer}>
        {clinic.logo_url ? (
          <Image source={{ uri: clinic.logo_url }} style={styles.clinicLogo} resizeMode="cover" />
        ) : (
          <LinearGradient
            colors={[gradientStart, gradientEnd]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.clinicLogo}
          >
            <Text style={styles.logoText}>{clinic.name?.[0]?.toUpperCase() || 'K'}</Text>
          </LinearGradient>
        )}
        <View style={[styles.onlineBadge, !isOpen && { backgroundColor: '#94A3B8' }]} />
      </View>

      <View style={styles.clinicInfo}>
        <View style={styles.clinicTopRow}>
          <Text numberOfLines={1} style={styles.clinicName}>
            {clinic.name}
          </Text>
          <View style={styles.ratingContainer}>
            <Star size={13} color={BLUE} fill={hasRating ? BLUE : 'none'} />
            <Text style={styles.ratingText}>
              {hasRating ? Number(clinic.rating).toFixed(1) : 'Yangi'}
            </Text>
          </View>
        </View>

        <Text numberOfLines={1} style={styles.clinicAddress}>
          {clinic.address || 'Manzil mavjud emas'}
        </Text>

        {Array.isArray(clinic.matched_services) && clinic.matched_services.length > 0 ? (
          <Text numberOfLines={1} style={styles.matchedServiceText}>
            Xizmatlar: {clinic.matched_services.map((service) => service.name).join(', ')}
          </Text>
        ) : (
          Array.isArray(clinic.services) && clinic.services.length > 0 && (
            <Text numberOfLines={1} style={styles.matchedServiceText}>
              Xizmatlar: {clinic.services.slice(0, 3).map((service) => service.name).join(', ')}
            </Text>
          )
        )}

        {clinic.patients_served != null && (
          <Text numberOfLines={1} style={styles.patientsText}>
            {clinic.patients_served} ta bemor xizmat oldi
          </Text>
        )}

        <View style={styles.clinicBottomRow}>
          <Text style={styles.distanceText}>
            {clinic.distance != null ? `${clinic.distance} km` : 'Masofa yo‘q'}
          </Text>
          <View style={styles.dot} />
          <Text style={[styles.openText, !isOpen && { color: '#94A3B8' }]}>
            {isOpen ? 'Ochiq' : 'Yopiq'}
          </Text>
          <Text style={[styles.workingHours, !isOpen && { color: '#94A3B8' }]}>
            {clinic.working_hours || '09:00–20:00'}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ======================================
// SEARCH SCREEN
// ======================================

export default function SearchScreen({ visible, onClose, clinics = [], onSelectClinic }) {
  const insets = useSafeAreaInsets();
  const inputRef = useRef(null);

  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);

  // So'nggi qidiruvlarni yuklash
  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(RECENT_KEY);
        if (stored) setRecent(JSON.parse(stored));
      } catch (e) {
        console.log('Recent searches load error:', e);
      }
    })();
  }, []);

  // Ekran yopilganda matnni tozalash
  useEffect(() => {
    if (!visible) setQuery('');
  }, [visible]);

  const persistRecent = async (list) => {
    setRecent(list);
    try {
      await AsyncStorage.setItem(RECENT_KEY, JSON.stringify(list));
    } catch (e) {
      console.log('Recent searches save error:', e);
    }
  };

  const saveRecent = (text) => {
    const value = text.trim();
    if (!value) return;
    const next = [value, ...recent.filter((r) => norm(r) !== norm(value))].slice(0, MAX_RECENT);
    persistRecent(next);
  };

  const removeRecent = (text) => persistRecent(recent.filter((r) => r !== text));
  const clearRecent = () => persistRecent([]);

  const trimmed = query.trim();
  const isSearching = trimmed.length > 0;

  useEffect(() => {
    if (!isSearching) {
      setSearchResults([]);
      setSearchLoading(false);
      return undefined;
    }

    let active = true;
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const response = await apiFetch(`/clinics/search?q=${encodeURIComponent(trimmed)}`);
        if (!response.ok) throw new Error(`Qidiruv xatosi (${response.status})`);
        const data = await response.json();
        const backendResults = Array.isArray(data)
          ? data
          : Array.isArray(data?.clinics)
            ? data.clinics
            : [];
        if (active) setSearchResults(backendResults);
      } catch (error) {
        if (active) {
          const q = norm(trimmed);
          setSearchResults((Array.isArray(clinics) ? clinics : []).filter(
            (clinic) => clinic && typeof clinic === 'object' && buildHaystack(clinic).includes(q)
          ));
        }
      } finally {
        if (active) setSearchLoading(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [trimmed, isSearching, clinics]);

  const results = useMemo(() => {
    if (!isSearching) return [];
    return searchResults;
  }, [searchResults, isSearching]);

  const handleSubmit = () => {
    saveRecent(query);
    Keyboard.dismiss();
  };

  const handleClinicPress = (clinic) => {
    saveRecent(query);
    Keyboard.dismiss();
    onSelectClinic && onSelectClinic(clinic);
  };

  const pickTerm = (text) => {
    setQuery(text);
    inputRef.current?.focus();
  };

  const handleClose = () => {
    Keyboard.dismiss();
    onClose && onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleClose}
      onShow={() => inputRef.current?.focus()}
    >
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

        {/* HEADER */}
        <View style={styles.header}>
          <TouchableOpacity activeOpacity={0.7} onPress={handleClose} style={styles.backButton}>
            <ArrowLeft color="#0F172A" size={22} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Qidiruv</Text>
          <TouchableOpacity activeOpacity={0.7} onPress={handleClose}>
            <Text style={styles.cancelText}>Bekor</Text>
          </TouchableOpacity>
        </View>

        {/* SEARCH INPUT */}
        <View style={styles.inputWrapper}>
          <View style={styles.inputBox}>
            <Search color={BLUE} size={19} />
            <TextInput
              ref={inputRef}
              value={query}
              onChangeText={setQuery}
              placeholder="Klinika yoki xizmat qidirish"
              placeholderTextColor="#94A3B8"
              style={styles.input}
              returnKeyType="search"
              onSubmitEditing={handleSubmit}
              autoCorrect={false}
              selectionColor={BLUE}
            />
            {query.length > 0 && (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setQuery('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.clearButton}
              >
                <X color="#64748B" size={13} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* CONTENT */}
        <ScrollView
          style={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 30 }}
        >
          {!isSearching ? (
            <>
              {/* SO'NGGI QIDIRUVLAR */}
              {recent.length > 0 && (
                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>So‘nggi qidiruvlar</Text>
                    <TouchableOpacity activeOpacity={0.7} onPress={clearRecent}>
                      <Text style={styles.sectionAction}>Tozalash</Text>
                    </TouchableOpacity>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.chipsRow}
                  >
                    {recent.map((item) => (
                      <TouchableOpacity
                        key={item}
                        activeOpacity={0.75}
                        style={styles.chip}
                        onPress={() => pickTerm(item)}
                      >
                        <Text style={styles.chipText}>{item}</Text>
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => removeRecent(item)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <X color="#64748B" size={13} />
                        </TouchableOpacity>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* OMMABOP XIZMATLAR */}
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { marginBottom: 6 }]}>Ommabop xizmatlar</Text>
                {POPULAR_SERVICES.map(({ name, icon: Icon }) => (
                  <TouchableOpacity
                    key={name}
                    activeOpacity={0.7}
                    style={styles.serviceRow}
                    onPress={() => pickTerm(name)}
                  >
                    <View style={styles.serviceIcon}>
                      <Icon color={BLUE} size={18} />
                    </View>
                    <Text style={styles.serviceName}>{name}</Text>
                    <ArrowUpLeft color="#94A3B8" size={17} />
                  </TouchableOpacity>
                ))}
              </View>
            </>
          ) : (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Qidiruv natijalari</Text>
                <Text style={styles.resultCount}>{results.length} ta klinika</Text>
              </View>

              {results.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTitle}>Hech narsa topilmadi</Text>
                  <Text style={styles.emptyText}>
                    Boshqa so‘z bilan urinib ko‘ring yoki xizmat nomini yozing.
                  </Text>
                </View>
              ) : (
                <>
                  {results.map((clinic) => (
                    <ResultCard
                      key={clinic.id || clinic.name}
                      clinic={clinic}
                      onPress={() => handleClinicPress(clinic)}
                    />
                  ))}
                  <View style={styles.footerRow}>
                    <MapPin color="#94A3B8" size={14} />
                    <Text style={styles.footerText}>Toshkent bo‘yicha natijalar</Text>
                  </View>
                </>
              )}
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  backButton: { padding: 4, marginRight: 8 },
  headerTitle: { flex: 1, color: '#0F172A', fontSize: 18, fontWeight: '700' },
  cancelText: { color: BLUE, fontSize: 14, fontWeight: '600' },

  inputWrapper: { paddingHorizontal: 16, paddingBottom: 14 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: BLUE,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    gap: 10,
  },
  input: { flex: 1, color: '#0F172A', fontSize: 14, paddingVertical: 0 },
  clearButton: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },

  content: { flex: 1, backgroundColor: '#F8FAFC' },
  section: { paddingHorizontal: 16, paddingTop: 20 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: { color: '#0F172A', fontSize: 14, fontWeight: '700' },
  sectionAction: { color: BLUE, fontSize: 12, fontWeight: '600' },
  resultCount: { color: '#64748B', fontSize: 11 },

  chipsRow: { gap: 8, paddingRight: 16 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipText: { color: '#0F172A', fontSize: 12, fontWeight: '500' },

  serviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 12,
  },
  serviceIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceName: { flex: 1, color: '#0F172A', fontSize: 14, fontWeight: '500' },

  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    borderWidth: 1,
    borderColor: '#E9EFF5',
    padding: 10,
    marginBottom: 10,
    gap: 11,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.035,
    shadowRadius: 5,
    elevation: 1,
  },
  logoContainer: { position: 'relative', width: 53, height: 53 },
  clinicLogo: {
    width: 53,
    height: 53,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoText: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  onlineBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#22C55E',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  clinicInfo: { flex: 1, justifyContent: 'center' },
  clinicTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  clinicName: { flex: 1, color: '#0F172A', fontSize: 13, fontWeight: '700', marginRight: 5 },
  ratingContainer: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { color: BLUE, fontSize: 11, fontWeight: '700' },
  clinicAddress: { color: '#64748B', fontSize: 10, marginBottom: 3 },
  matchedServiceText: { color: '#0083CA', fontSize: 9, fontWeight: '600', marginBottom: 3 },
  patientsText: { color: '#94A3B8', fontSize: 9, marginBottom: 4 },
  clinicBottomRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  distanceText: { color: '#64748B', fontSize: 9 },
  dot: { width: 3, height: 3, borderRadius: 2, backgroundColor: '#94A3B8' },
  openText: { color: '#16A34A', fontSize: 9, fontWeight: '600' },
  workingHours: { color: '#16A34A', fontSize: 9 },

  emptyBox: { alignItems: 'center', paddingVertical: 50 },
  emptyTitle: { color: '#0F172A', fontSize: 14, fontWeight: '700', marginBottom: 6 },
  emptyText: { color: '#64748B', fontSize: 12, textAlign: 'center', maxWidth: 250 },

  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 2,
  },
  footerText: { color: '#94A3B8', fontSize: 11 },
});