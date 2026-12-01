import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
  StatusBar,
  Dimensions,
  Linking,
  Alert,
} from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { apiFetch } from '../../utils/api';
import {
  ArrowLeft,
  Heart,
  Star,
  MapPin,
  ChevronRight,
  CalendarPlus,
} from 'lucide-react-native';
import QabulgaYoz, { formatPrice, formatDate, getInitials } from './qabulga_yoz';

const BLUE = '#0083CA';
const ORANGE = '#F59E0B';
const GREEN = '#16A34A';
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const IMAGE_HEIGHT = 190;

const TABS = ['Xizmatlar', 'Shifokorlar', 'Sharhlar'];

// ======================================
// YORDAMCHI FUNKSIYALAR
// ======================================

const getGallery = (clinic) => {
  const raw = clinic?.images || clinic?.photos || clinic?.gallery || [];
  const list = Array.isArray(raw)
    ? raw.map((i) => (typeof i === 'string' ? i : i?.url || i?.image || i?.uri)).filter(Boolean)
    : [];
  if (list.length > 0) return list;
  if (clinic?.logo_url) return [clinic.logo_url];
  return [];
};

function Stars({ count = 5, size = 12, color = BLUE }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {Array.from({ length: count }).map((_, i) => (
        <Star key={i} size={size} color={color} fill={color} />
      ))}
    </View>
  );
}

// ======================================
// TAB KONTENTLARI
// ======================================

function ServicesTab({ services, onBook, loading }) {
  return (
    <View style={styles.tabContent}>
      <Text style={styles.tabTitle}>Xizmatlar va narxlar</Text>

      {loading ? (
        <Text style={styles.emptyText}>Xizmatlar yuklanmoqda...</Text>
      ) : services.length === 0 ? (
        <Text style={styles.emptyText}>Xizmatlar hali qo‘shilmagan</Text>
      ) : (
        <View style={styles.listCard}>
          {services.map((s, index) => (
            <TouchableOpacity
              key={s.id || s.name || index}
              activeOpacity={0.7}
              onPress={() => onBook(s)}
              style={[styles.serviceRow, index < services.length - 1 && styles.rowDivider]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.serviceName}>{s.name}</Text>
                {!!(s.duration || s.duration_minutes) && (
                  <Text style={styles.serviceDuration}>
                    {/^[0-9]+$/.test(String(s.duration || s.duration_minutes))
                      ? `${s.duration || s.duration_minutes} daqiqa`
                      : s.duration || `${s.duration_minutes} daqiqa`}
                  </Text>
                )}
              </View>
              <Text style={styles.servicePrice}>
                {formatPrice(s.price)}
                {s.price_from ? 'dan' : ''}
              </Text>
              <ChevronRight color="#64748B" size={17} />
            </TouchableOpacity>
          ))}
        </View>
      )}

      <Text style={styles.noteText}>Yakuniy narx shifokor ko‘rigidan so‘ng aniqlanadi.</Text>
    </View>
  );
}

function DoctorsTab({ doctors, onBook, loading }) {
  return (
    <View style={styles.tabContent}>
      <Text style={styles.tabTitle}>{doctors.length} mutaxassis</Text>

      {loading ? (
        <Text style={styles.emptyText}>Shifokorlar yuklanmoqda...</Text>
      ) : doctors.length === 0 ? (
        <Text style={styles.emptyText}>Shifokorlar hali qo‘shilmagan</Text>
      ) : (
        doctors.map((d, index) => {
          const exp = d.experience ?? d.experience_years;
          const rating = d.rating != null ? Number(d.rating) : null;
          return (
            <View key={d.id || d.name || index} style={styles.doctorCard}>
              {d.photo_url ? (
                <Image source={{ uri: d.photo_url }} style={styles.doctorAvatar} />
              ) : (
                <View style={styles.doctorAvatar}>
                  <Text style={styles.doctorAvatarText}>{getInitials(d.name)}</Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.doctorName}>{d.name}</Text>
                <Text style={styles.doctorMeta}>
                  {d.specialty}
                  {exp ? ` · ${exp} yil tajriba` : ''}
                </Text>
                {!!d.description && <Text style={styles.doctorMeta}>{d.description}</Text>}
                {d.price != null && (
                  <Text style={styles.doctorMeta}>
                    {formatPrice(d.price)}{d.price_from ? 'dan' : ''}
                    {d.duration ? ` · ${d.duration} daqiqa` : ''}
                  </Text>
                )}
                <View style={styles.doctorBottom}>
                  {rating != null && !isNaN(rating) && (
                    <Text style={styles.doctorRating}>★ {rating.toFixed(1)}</Text>
                  )}
                  <TouchableOpacity activeOpacity={0.7} onPress={() => onBook(d)}>
                    <Text style={styles.doctorBook}>Qabulga yozilish</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

function ReviewsTab({ reviews, rating, count }) {
  const hasRating = rating != null && !isNaN(Number(rating)) && Number(rating) > 0;
  const total = count ?? reviews.length;

  return (
    <View style={styles.tabContent}>
      <View style={styles.ratingSummary}>
        <Text style={styles.bigRating}>{hasRating ? Number(rating).toFixed(1) : '—'}</Text>
        <View style={{ marginLeft: 12 }}>
          {hasRating && <Stars count={Math.round(Number(rating))} size={17} />}
          <Text style={styles.reviewCount}>{total} ta sharh</Text>
        </View>
      </View>

      {reviews.length === 0 ? (
        <Text style={styles.emptyText}>Hozircha sharhlar yo‘q</Text>
      ) : (
        reviews.map((r, index) => (
          <View key={r.id || index} style={styles.reviewCard}>
            <View style={styles.reviewTop}>
              <Text style={styles.reviewAuthor}>{r.author || r.name || 'Foydalanuvchi'}</Text>
              <Text style={styles.reviewDate}>{formatDate(r.date || r.created_at)}</Text>
            </View>
            <Stars count={Math.max(1, Math.min(5, Math.round(Number(r.rating) || 5)))} size={11} />
            <Text style={styles.reviewText}>{r.text || r.comment}</Text>
          </View>
        ))
      )}
    </View>
  );
}

// ======================================
// ASOSIY KOMPONENT
// ======================================

export default function ClinicDetailModal({
  visible,
  onClose,
  clinic: clinicSummary,
  user,
  onSubmit,
  onBooked,
  onGoAppointments,
  onGoHome,
}) {
  const insets = useSafeAreaInsets();
  const galleryRef = useRef(null);

  const [activeTab, setActiveTab] = useState('Xizmatlar');
  const [imageIndex, setImageIndex] = useState(0);
  const [liked, setLiked] = useState(false);
  const [clinicDetails, setClinicDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState('');
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingPreset, setBookingPreset] = useState({ service: null, doctor: null });

  useEffect(() => {
    if (!visible || !clinicSummary?.id) {
      setClinicDetails(null);
      setDetailsError('');
      setDetailsLoading(false);
      return undefined;
    }

    let isCurrentRequest = true;
    setClinicDetails(null);
    setDetailsError('');
    setDetailsLoading(true);

    apiFetch(`/clinics/${clinicSummary.id}`)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Klinika ma’lumotlarini yuklab bo‘lmadi (${response.status})`);
        }
        const data = await response.json();
        if (isCurrentRequest) setClinicDetails(data);
      })
      .catch((error) => {
        if (isCurrentRequest) setDetailsError(error?.message || 'Ulanishda xatolik yuz berdi');
      })
      .finally(() => {
        if (isCurrentRequest) setDetailsLoading(false);
      });

    return () => {
      isCurrentRequest = false;
    };
  }, [visible, clinicSummary?.id]);

  // Har safar yangi klinika ochilganda holatni tiklash
  useEffect(() => {
    if (visible) {
      setActiveTab('Xizmatlar');
      setImageIndex(0);
      setLiked(false);
      galleryRef.current?.scrollTo({ x: 0, animated: false });
    } else {
      setBookingOpen(false);
    }
  }, [visible, clinicSummary?.id]);

  const clinic = clinicSummary
    ? { ...clinicSummary, ...(clinicDetails || {}) }
    : null;
  if (!clinic) return null;

  const gallery = getGallery(clinic);
  const hasRating =
    clinic.rating != null && !isNaN(Number(clinic.rating)) && Number(clinic.rating) > 0;
  const services = Array.isArray(clinic.services)
    ? clinic.services.filter((s) => s && typeof s === 'object')
    : [];
  const doctors = Array.isArray(clinic.doctors)
    ? clinic.doctors.filter((d) => d && typeof d === 'object')
    : [];
  const reviews = Array.isArray(clinic.reviews)
    ? clinic.reviews.filter((r) => r && typeof r === 'object')
    : [];

  // Xizmat yoki shifokor kartasidan bosilsa -- o'sha oldindan tanlangan holda ochiladi
  const handleBook = (target) => {
    const isDoctor = !!target && doctors.includes(target);
    setBookingPreset({
      service: target && !isDoctor ? target : null,
      doctor: isDoctor ? target : null,
    });
    setBookingOpen(true);
  };

  const openMap = () => {
    const lat = clinic.latitude ?? clinic.lat;
    const lng = clinic.longitude ?? clinic.lng ?? clinic.lon;
    const url =
      lat != null && lng != null
        ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            clinic.address || clinic.name || ''
          )}`;
    Linking.openURL(url).catch(() => Alert.alert('Xatolik', 'Xaritani ochib bo‘lmadi'));
  };

  const onGalleryScroll = (e) => {
    const index = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
    setImageIndex(index);
  };

  const gradientStart = clinic.gradient_start || '#43BCEB';
  const gradientEnd = clinic.gradient_end || '#0083CA';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 24 }}
          bounces={false}
        >
          {/* RASM GALEREYASI */}
          <View style={styles.galleryWrap}>
            {gallery.length > 0 ? (
              <ScrollView
                ref={galleryRef}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={onGalleryScroll}
              >
                {gallery.map((uri, i) => (
                  <Image
                    key={`${uri}-${i}`}
                    source={{ uri }}
                    style={styles.galleryImage}
                    resizeMode="cover"
                  />
                ))}
              </ScrollView>
            ) : (
              <LinearGradient
                colors={[gradientStart, gradientEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.galleryImage, styles.galleryPlaceholder]}
              >
                <Text style={styles.placeholderLetter}>
                  {clinic.name?.[0]?.toUpperCase() || 'K'}
                </Text>
              </LinearGradient>
            )}

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={onClose}
              style={[styles.roundButton, { top: insets.top + 10, left: 16 }]}
            >
              <ArrowLeft color="#0F172A" size={20} />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setLiked((v) => !v)}
              style={[styles.roundButton, { top: insets.top + 10, right: 16 }]}
            >
              <Heart color={BLUE} fill={liked ? BLUE : 'none'} size={20} />
            </TouchableOpacity>

            {gallery.length > 1 && (
              <View style={styles.counter}>
                <Text style={styles.counterText}>
                  {imageIndex + 1}/{gallery.length}
                </Text>
              </View>
            )}
          </View>

          {/* MA'LUMOT */}
          <View style={styles.infoSection}>
            <View style={styles.nameRow}>
              <Text numberOfLines={1} style={styles.clinicName}>
                {clinic.name}
              </Text>
              <View style={styles.ratingBox}>
                <Star size={15} color={BLUE} fill={hasRating ? BLUE : 'none'} />
                <Text style={styles.ratingText}>
                  {hasRating ? Number(clinic.rating).toFixed(1) : 'Yangi'}
                </Text>
              </View>
            </View>

            {clinic.patients_served != null && (
              <Text style={styles.patientsText}>{clinic.patients_served} ta bemor xizmat oldi</Text>
            )}
            {!!clinic.description && (
              <Text style={styles.descriptionText}>{clinic.description}</Text>
            )}

            <View style={styles.addressRow}>
              <MapPin color="#94A3B8" size={16} />
              <Text numberOfLines={1} style={styles.addressText}>
                {clinic.address || 'Manzil mavjud emas'}
                {clinic.distance != null ? ` · ${clinic.distance} km` : ''}
              </Text>
            </View>

            <View style={styles.statusRow}>
              {(clinic.is_open != null || clinic.working_hours) && (
                <View style={[styles.openBadge, clinic.is_open === false && styles.closedBadge]}>
                  <Text style={[styles.openBadgeText, clinic.is_open === false && { color: '#64748B' }]}>
                    {clinic.is_open == null ? clinic.working_hours : clinic.is_open ? 'Ochiq' : 'Yopiq'}
                    {clinic.working_hours && clinic.is_open != null ? ` · ${clinic.working_hours}` : ''}
                  </Text>
                </View>
              )}
              <TouchableOpacity activeOpacity={0.7} onPress={openMap}>
                <Text style={styles.mapLink}>Xaritada</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* TABLAR */}
          <View style={styles.tabsRow}>
            {TABS.map((tab) => {
              const isActive = activeTab === tab;
              return (
                <TouchableOpacity
                  key={tab}
                  activeOpacity={0.7}
                  style={styles.tabButton}
                  onPress={() => setActiveTab(tab)}
                >
                  <Text style={[styles.tabText, isActive && styles.tabTextActive]}>{tab}</Text>
                  <View style={[styles.tabUnderline, isActive && styles.tabUnderlineActive]} />
                </TouchableOpacity>
              );
            })}
          </View>

          {detailsLoading && (
            <View style={styles.dataStatus}>
              <Text style={styles.emptyText}>Klinika ma’lumotlari yuklanmoqda...</Text>
            </View>
          )}
          {!!detailsError && (
            <View style={styles.dataStatus}>
              <Text style={styles.errorText}>{detailsError}</Text>
            </View>
          )}

          <View style={styles.tabsBody}>
            {activeTab === 'Xizmatlar' && (
              <ServicesTab services={services} onBook={handleBook} loading={detailsLoading} />
            )}
            {activeTab === 'Shifokorlar' && (
              <DoctorsTab doctors={doctors} onBook={handleBook} loading={detailsLoading} />
            )}
            {activeTab === 'Sharhlar' && (
              <ReviewsTab
                reviews={reviews}
                rating={clinic.rating}
                count={clinic.reviews_count}
              />
            )}
          </View>
        </ScrollView>

        {/* PASTKI TUGMA */}
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <TouchableOpacity activeOpacity={0.85} style={styles.bookButton} onPress={() => handleBook()}>
            <CalendarPlus color="#FFFFFF" size={20} />
            <Text style={styles.bookButtonText}>Qabulga yozilish</Text>
          </TouchableOpacity>
        </View>

        {/* QABULGA YOZILISH OYNASI */}
        <QabulgaYoz
          visible={bookingOpen}
          onClose={() => setBookingOpen(false)}
          clinic={clinic}
          services={services}
          doctors={doctors}
          initialService={bookingPreset.service}
          initialDoctor={bookingPreset.doctor}
          user={user}
          onSubmit={onSubmit}
          onBooked={onBooked}
          onGoAppointments={() => {
            setBookingOpen(false);
            onClose?.();
            onGoAppointments?.();
          }}
          onGoHome={() => {
            setBookingOpen(false);
            onClose?.();
            onGoHome?.();
          }}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },

  // Galereya
  galleryWrap: { width: SCREEN_WIDTH, height: IMAGE_HEIGHT + 24, backgroundColor: '#E2E8F0' },
  galleryImage: { width: SCREEN_WIDTH, height: IMAGE_HEIGHT + 24 },
  galleryPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  placeholderLetter: { color: '#FFFFFF', fontSize: 64, fontWeight: '800' },
  roundButton: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  counter: {
    position: 'absolute',
    right: 14,
    bottom: 12,
    backgroundColor: 'rgba(15,23,42,0.55)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  counterText: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },

  // Ma'lumot
  infoSection: { backgroundColor: '#FFFFFF', paddingHorizontal: 18, paddingTop: 16, paddingBottom: 14 },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  clinicName: { flex: 1, color: '#0F172A', fontSize: 24, fontWeight: '800', marginRight: 10 },
  ratingBox: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { color: BLUE, fontSize: 15, fontWeight: '700' },
  patientsText: { color: '#64748B', fontSize: 12, marginTop: 8 },
  descriptionText: { color: '#475569', fontSize: 13, lineHeight: 19, marginTop: 10 },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9 },
  addressText: { flex: 1, color: '#64748B', fontSize: 13 },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  openBadge: {
    backgroundColor: '#E8F8EE',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
  },
  closedBadge: { backgroundColor: '#F1F5F9' },
  openBadgeText: { color: GREEN, fontSize: 11, fontWeight: '600' },
  mapLink: { color: BLUE, fontSize: 13, fontWeight: '700' },
  dataStatus: { backgroundColor: '#FFFFFF', paddingHorizontal: 18, paddingTop: 12 },
  errorText: { color: '#B91C1C', fontSize: 13 },

  // Tablar
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F6',
  },
  tabButton: { flex: 1, alignItems: 'center', paddingTop: 14 },
  tabText: { color: '#64748B', fontSize: 14, fontWeight: '500', paddingBottom: 12 },
  tabTextActive: { color: '#0F172A', fontWeight: '700' },
  tabUnderline: { height: 2.5, width: '56%', borderRadius: 2, backgroundColor: 'transparent' },
  tabUnderlineActive: { backgroundColor: ORANGE },

  tabsBody: { minHeight: 280 },
  tabContent: { paddingHorizontal: 16, paddingTop: 20 },
  tabTitle: { color: '#0F172A', fontSize: 17, fontWeight: '700', marginBottom: 14, marginLeft: 2 },
  emptyText: { color: '#94A3B8', fontSize: 13, textAlign: 'center', paddingVertical: 30 },

  // Xizmatlar
  listCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 1,
  },
  serviceRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 8 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: '#EEF2F6' },
  serviceName: { color: '#0F172A', fontSize: 14, fontWeight: '600' },
  serviceDuration: { color: '#94A3B8', fontSize: 12, marginTop: 3 },
  servicePrice: { color: BLUE, fontSize: 13, fontWeight: '700' },
  noteText: { color: '#94A3B8', fontSize: 11, marginTop: 14, marginLeft: 4 },

  // Shifokorlar
  doctorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    gap: 14,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 1,
  },
  doctorAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doctorAvatarText: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  doctorName: { color: '#0F172A', fontSize: 15, fontWeight: '700', marginBottom: 3 },
  doctorMeta: { color: '#64748B', fontSize: 12, marginBottom: 3 },
  doctorBottom: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  doctorRating: { color: BLUE, fontSize: 12, fontWeight: '700' },
  doctorBook: { color: BLUE, fontSize: 12, fontWeight: '700' },

  // Sharhlar
  ratingSummary: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, marginLeft: 2 },
  bigRating: { color: '#0F172A', fontSize: 40, fontWeight: '800' },
  reviewCount: { color: '#64748B', fontSize: 12, marginTop: 5 },
  reviewCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 1,
  },
  reviewTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  reviewAuthor: { color: '#0F172A', fontSize: 14, fontWeight: '700' },
  reviewDate: { color: '#94A3B8', fontSize: 11 },
  reviewText: { color: '#64748B', fontSize: 13, lineHeight: 19, marginTop: 10 },

  // Pastki tugma
  bottomBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EEF2F6',
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  bookButton: {
    height: 54,
    borderRadius: 16,
    backgroundColor: BLUE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  bookButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});