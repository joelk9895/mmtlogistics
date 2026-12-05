import React, { useState, useEffect, useCallback, useMemo, memo } from 'react';
import {
  View,
  Text,
  ScrollView,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Alert,
  Platform,
  Modal,
  KeyboardAvoidingView,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Fonts, MinimalTheme } from '@/constants/theme';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useLocationStatus } from '@/context/LocationContext';
import { openGoogleMaps, openWaze, callPhoneNumber } from '@/utils/navigation';
import {
  captureProofPhoto,
  pickProofPhotoFromLibrary,
  processAndUploadProof,
  ProofAttachment,
} from '@/services/proofService';
import { AppleSymbol } from '@/components/glass/AppleSymbol';
import { verifyLocationWithinBuffer, formatDistance } from '@/utils/geo';
import { WaybillModal } from '@/components/WaybillModal';
import { SignaturePadModal } from '@/components/SignaturePadModal';
import { SignatureImage } from '@/components/SignatureImage';
import { StorageImage } from '@/components/StorageImage';
import { buildWaybillStateFromOrder, resolveOrderForWaybill } from '@/utils/waybill';
import { extractMobileOrderProofs, hasAnyOrderProofPhotos } from '@/utils/order-proofs';

export interface DriverTask {
  id: string;
  orderId: string;
  trackingNumber: string;
  customerName: string;
  taskType: 'PICKUP' | 'INTERMEDIATE' | 'DROPOFF';
  taskTitle: string;
  taskSubtitle: string;
  locationId?: string;
  sequence: number;
  totalStops: number;
  address: string;
  city?: string;
  latitude?: number | null;
  longitude?: number | null;
  contactName?: string | null;
  contactPhone?: string | null;
  scheduledDate?: string | null;
  instructions?: string | null;
  cargoDescription?: string | null;
  weightKg?: number | null;
  pallets?: number | null;
  driverTa?: number | null;
  orderStatus: string;
  order: any;
  isPickup: boolean;
  isDropoff: boolean;
}

const ManifestOrderRow = memo(function ManifestOrderRow({
  item,
  onOpenWaybill,
  onOpenProofs,
}: {
  item: any;
  onOpenWaybill: (order: any) => void;
  onOpenProofs: (order: any) => void;
}) {
  const showProofsButton =
    item.status === 'DELIVERED' || hasAnyOrderProofPhotos(item.attachmentReferences);

  return (
    <View style={styles.manifestItemRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.manifestItemTracking}>{item.trackingNumber}</Text>
        <Text style={styles.manifestItemCustomer}>
          {item.customer?.companyName || 'General Freight'}
        </Text>
      </View>
      {showProofsButton && (
        <TouchableOpacity
          style={styles.manifestProofMiniBtn}
          onPress={() => onOpenProofs(item)}
          activeOpacity={0.7}
        >
          <AppleSymbol iosName="photo.on.rectangle.angled" fallbackName="images-outline" size={12} color="#30D158" />
          <Text style={styles.manifestProofMiniText}>Proofs</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity
        style={styles.manifestWaybillMiniBtn}
        onPress={() => onOpenWaybill(item)}
        activeOpacity={0.7}
      >
        <AppleSymbol iosName="doc.text.fill" fallbackName="document-text" size={12} color="#c49a2c" />
        <Text style={styles.manifestWaybillMiniText}>Waybill</Text>
      </TouchableOpacity>
      <View style={styles.manifestStatusBadge}>
        <Text style={styles.manifestStatusText}>{item.status.replace('_', ' ')}</Text>
      </View>
    </View>
  );
});

export default function DriverConsoleScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { driver, logout } = useAuth();
  const { isTracking } = useLocationStatus();
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAllJobs, setShowAllJobs] = useState(false);
  const [jobListFilter, setJobListFilter] = useState<'ACTIVE' | 'DELIVERED' | 'ALL'>('ACTIVE');

  // Proof & Task Completion Modal
  const [activeTaskToComplete, setActiveTaskToComplete] = useState<DriverTask | null>(null);
  const [proofModalVisible, setProofModalVisible] = useState(false);
  const [proofPhotoUri, setProofPhotoUri] = useState<string | null>(null);
  const [receiverOrContactName, setReceiverOrContactName] = useState('');
  const [proofNotes, setProofNotes] = useState('');
  const [submittingProof, setSubmittingProof] = useState(false);

  // 1km Pickup Location Geofence Verification State
  const [isVerifyingLocation, setIsVerifyingLocation] = useState(false);
  const [verifiedLocationInfo, setVerifiedLocationInfo] = useState<{
    distanceMeters: number | null;
    distanceKm: number | null;
    driverCoords: { latitude: number; longitude: number } | null;
    targetCoords: { latitude: number; longitude: number } | null;
    isCoordinateMissing?: boolean;
  } | null>(null);

  // Navigation selector modal
  const [navTarget, setNavTarget] = useState<{
    latitude?: number | null;
    longitude?: number | null;
    address: string;
    title: string;
  } | null>(null);
  const [navModalVisible, setNavModalVisible] = useState(false);

  // Waybill Consignment Note State
  const [waybillModalVisible, setWaybillModalVisible] = useState(false);
  const [selectedWaybillOrder, setSelectedWaybillOrder] = useState<any>(null);
  const [orderProofsTarget, setOrderProofsTarget] = useState<any>(null);

  // Handwritten POD Signature State
  const [podSignatureUri, setPodSignatureUri] = useState<string | null>(null);
  const [podSignatureModalVisible, setPodSignatureModalVisible] = useState(false);

  const handleLogoutPress = () => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && !window.confirm('Are you sure you want to log out?')) {
        return;
      }
      void logout();
      return;
    }

    Alert.alert('Log Out', 'Are you sure you want to log out of your driver account?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: () => {
          void logout();
        },
      },
    ]);
  };

  const fetchJobs = useCallback(async (bypassCache = false) => {
    try {
      const res = await api.getJobs(undefined, bypassCache);
      if (res?.orders) {
        setJobs(res.orders);
      }
    } catch (err: any) {
      console.warn('Failed to load driver jobs:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchJobs(true);
  };

  /**
   * Normalize an order into an ordered list of stops.
   */
  const getOrderStops = useCallback((order: any) => {
    if (Array.isArray(order.locations) && order.locations.length > 0) {
      return [...order.locations].sort((a: any, b: any) => (a.sequence ?? 0) - (b.sequence ?? 0));
    }

    const stops: any[] = [];
    if (order.pickupLocation) {
      stops.push({
        id: `${order.id}-pickup`,
        locationType: 'PICKUP',
        sequence: 1,
        address: order.pickupLocation,
        city: order.pickupCity,
        contactName: order.senderName,
        contactPhone: order.senderPhone,
        scheduledDate: order.pickupDate,
        actualDate: order.actualPickup,
        instructions: order.pickupInstructions,
        latitude: order.pickupLatitude,
        longitude: order.pickupLongitude,
      });
    }

    if (order.dropoffLocation) {
      stops.push({
        id: `${order.id}-dropoff`,
        locationType: 'DROPOFF',
        sequence: stops.length + 1,
        address: order.dropoffLocation,
        city: order.dropoffCity,
        contactName: order.receiverName,
        contactPhone: order.receiverPhone,
        scheduledDate: order.deliveryDate,
        actualDate: order.actualDelivery,
        instructions: order.deliveryInstructions,
        latitude: order.dropoffLatitude,
        longitude: order.dropoffLongitude,
      });
    }

    return stops;
  }, []);

  /**
   * Identifies the single next incomplete task.
   */
  const { currentTask, upcomingTasks } = useMemo<{
    currentTask: DriverTask | null;
    upcomingTasks: DriverTask[];
  }>(() => {
    const activeOrders = jobs.filter(
      (j) => j.status === 'PENDING' || j.status === 'IN_TRANSIT' || j.status === 'ASSIGNED'
    );

    const allIncompleteTasks: DriverTask[] = [];

    for (const order of activeOrders) {
      const stops = getOrderStops(order);
      const totalStops = stops.length || 2;

      for (let i = 0; i < stops.length; i++) {
        const stop = stops[i];
        const isDone = !!stop.actualDate;

        if (!isDone) {
          const type = (stop.locationType || (i === 0 ? 'PICKUP' : 'DROPOFF')).toUpperCase();
          const isPickup = type === 'PICKUP' || i === 0;
          const isDropoff = type === 'DROPOFF' || i === stops.length - 1;

          let taskTitle = 'Next Stop';
          if (isPickup) taskTitle = 'Pick Up Cargo';
          else if (isDropoff) taskTitle = 'Final Delivery (POD)';
          else taskTitle = `Intermediate Stop ${i + 1}`;

          allIncompleteTasks.push({
            id: stop.id || `${order.id}-stop-${i}`,
            orderId: order.id,
            trackingNumber: order.trackingNumber || order.id.slice(0, 8),
            customerName: order.customer?.companyName || order.customer?.name || 'Assigned Shipper',
            taskType: isPickup ? 'PICKUP' : isDropoff ? 'DROPOFF' : 'INTERMEDIATE',
            taskTitle,
            taskSubtitle: isPickup
              ? 'Load cargo & inspect bill of lading'
              : isDropoff
              ? 'Unload & capture recipient signature/proof'
              : 'Waypoint arrival & document verification',
            locationId: stop.id,
            sequence: stop.sequence ?? i + 1,
            totalStops,
            address: stop.address || 'Location on dispatch sheet',
            city: stop.city || order.pickupCity || order.dropoffCity,
            latitude: stop.latitude,
            longitude: stop.longitude,
            contactName: stop.contactName,
            contactPhone: stop.contactPhone,
            scheduledDate: stop.scheduledDate,
            instructions: stop.instructions,
            cargoDescription: order.cargoDescription,
            weightKg: order.weightKg,
            pallets: order.pallets,
            driverTa: order.driverTa,
            orderStatus: order.status,
            order,
            isPickup,
            isDropoff,
          });
        }
      }
    }

    if (allIncompleteTasks.length === 0) {
      return { currentTask: null, upcomingTasks: [] };
    }

    const next = allIncompleteTasks[0];
    const remaining = allIncompleteTasks.slice(1);

    return { currentTask: next, upcomingTasks: remaining };
  }, [jobs, getOrderStops]);

  // Handle open navigation options modal
  const handleStartNavigation = (task: DriverTask) => {
    setNavTarget({
      latitude: task.latitude,
      longitude: task.longitude,
      address: `${task.address}${task.city ? `, ${task.city}` : ''}`,
      title: `${task.taskTitle} · ${task.trackingNumber}`,
    });
    setNavModalVisible(true);
  };

  const handleLaunchGoogleMaps = () => {
    if (!navTarget) return;
    setNavModalVisible(false);
    openGoogleMaps({
      latitude: navTarget.latitude,
      longitude: navTarget.longitude,
      address: navTarget.address,
    });
  };

  const handleLaunchWaze = () => {
    if (!navTarget) return;
    setNavModalVisible(false);
    openWaze({
      latitude: navTarget.latitude,
      longitude: navTarget.longitude,
      address: navTarget.address,
    });
  };

  // Open Proof & Completion modal (with 1km geofence verification for pickup)
  const handleOpenCompletionModal = async (task: DriverTask) => {
    const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';
    if (task.isPickup) {
      if (isDev) {
        // Dev build: Geofence disabled for easy testing
        setVerifiedLocationInfo({
          distanceMeters: 50,
          distanceKm: 0.05,
          driverCoords: { latitude: 24.7136, longitude: 46.6753 },
          targetCoords: { latitude: 24.7136, longitude: 46.6753 },
          isCoordinateMissing: false,
        });
      } else {
        setIsVerifyingLocation(true);
        try {
          const result = await verifyLocationWithinBuffer(task, 1.0);

          if (result.error) {
            Alert.alert('GPS Location Required', result.error, [
              { text: 'Retry', onPress: () => handleOpenCompletionModal(task) },
              { text: 'Cancel', style: 'cancel' },
            ]);
            return;
          }

          if (!result.verified) {
            const distStr = result.distanceKm !== null ? formatDistance(result.distanceKm) : 'Unknown distance';
            Alert.alert(
              'Pickup Location Verification Failed',
              `You are currently ${distStr} away from the verified pickup site (${task.address}).\n\nTo ensure dispatch compliance, you must be within a 1.0 km radius buffer of the pickup location to complete pickup.`,
              [
                {
                  text: 'Navigate to Pickup',
                  onPress: () => handleStartNavigation(task),
                },
                {
                  text: 'Retry GPS Check',
                  onPress: () => handleOpenCompletionModal(task),
                },
                { text: 'Cancel', style: 'cancel' },
              ]
            );
            return;
          }

          setVerifiedLocationInfo({
            distanceMeters: result.distanceMeters,
            distanceKm: result.distanceKm,
            driverCoords: result.driverCoords,
            targetCoords: result.targetCoords,
            isCoordinateMissing: result.isCoordinateMissing,
          });
        } finally {
          setIsVerifyingLocation(false);
        }
      }
    } else {
      setVerifiedLocationInfo(null);
    }

    setActiveTaskToComplete(task);
    setProofPhotoUri(null);
    setPodSignatureUri(null);
    setReceiverOrContactName('');
    setProofNotes('');
    setProofModalVisible(true);
  };

  // Photo handlers
  const handleTakePhoto = async () => {
    const uri = await captureProofPhoto();
    if (uri) setProofPhotoUri(uri);
  };

  const handlePickPhoto = async () => {
    const uri = await pickProofPhotoFromLibrary();
    if (uri) setProofPhotoUri(uri);
  };

  // Submit proof and advance task
  const handleConfirmTaskCompletion = async () => {
    if (!activeTaskToComplete) return;

    setSubmittingProof(true);
    try {
      const task = activeTaskToComplete;
      const nowIso = new Date().toISOString();

      const activeSignature = podSignatureUri || savedTaskSignature;

      const proofArtifact: ProofAttachment = await processAndUploadProof(proofPhotoUri, {
        orderId: task.orderId,
        taskType: task.taskType,
        stopSequence: task.sequence,
        locationAddress: task.address,
        receiverName: receiverOrContactName.trim() || undefined,
        notes: proofNotes.trim() || undefined,
        signatureUri: activeSignature,
      });

      const payload: any = {
        completedLocationId: task.locationId,
        locationNotes: proofNotes.trim() || undefined,
        attachmentReferences: JSON.stringify(proofArtifact),
        receiverSignature: activeSignature || undefined,
      };

      if (task.isPickup) {
        payload.status = 'IN_TRANSIT';
        payload.actualPickup = nowIso;
        if (verifiedLocationInfo?.driverCoords) {
          payload.driverLatitude = verifiedLocationInfo.driverCoords.latitude;
          payload.driverLongitude = verifiedLocationInfo.driverCoords.longitude;
        }
        if (verifiedLocationInfo?.distanceMeters !== null && verifiedLocationInfo?.distanceMeters !== undefined) {
          payload.pickupDistanceMeters = verifiedLocationInfo.distanceMeters;
        }
        if (proofNotes.trim()) {
          payload.notes = `[Pickup Proof]: ${proofNotes.trim()}`;
        }
      } else if (task.isDropoff) {
        payload.status = 'DELIVERED';
        payload.actualDelivery = nowIso;
        payload.podStatus = 'DELIVERED';
        payload.deliveryStatus = 'DELIVERED';
        if (receiverOrContactName.trim()) {
          payload.receiver = receiverOrContactName.trim();
        }
        if (proofNotes.trim()) {
          payload.notes = `[Delivery POD]: ${proofNotes.trim()}`;
        }
      }

      await api.updateJobStatus(task.orderId, payload);

      setProofModalVisible(false);
      setActiveTaskToComplete(null);
      setPodSignatureUri(null);
      await fetchJobs(true);

      Alert.alert(
        'Task Completed!',
        `${task.taskTitle} for ${task.trackingNumber} recorded successfully.`
      );
    } catch (err: any) {
      console.error('Failed to complete task:', err);
      Alert.alert('Update Failed', err.message || 'Could not complete task. Please try again.');
    } finally {
      setSubmittingProof(false);
    }
  };

  const filteredJobs = useMemo(
    () =>
      jobs.filter((j) => {
        if (jobListFilter === 'ACTIVE') return j.status === 'PENDING' || j.status === 'IN_TRANSIT';
        if (jobListFilter === 'DELIVERED') return j.status === 'DELIVERED';
        return true;
      }),
    [jobs, jobListFilter]
  );

  const savedTaskSignature = useMemo(
    () => (currentTask?.order ? buildWaybillStateFromOrder(currentTask.order, driver).receiverSignature : null),
    [currentTask?.order, driver]
  );

  const effectiveTaskSignature = podSignatureUri || savedTaskSignature;

  const handleSaveHomeHandoverSignature = useCallback(
    async (sigDataUrl: string) => {
      setPodSignatureUri(sigDataUrl);
      if (!currentTask?.orderId) {
        return;
      }

      try {
        await api.updateJobStatus(currentTask.orderId, {
          receiverSignature: sigDataUrl,
          attachmentReferences: JSON.stringify({
            type: 'HANDOVER_SIGNATURE',
            signatureUri: sigDataUrl,
            receiverName: receiverOrContactName.trim() || currentTask.contactName || undefined,
            timestamp: new Date().toISOString(),
          }),
        });
        await fetchJobs(true);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Could not save signature to server.';
        Alert.alert('Signature Save Failed', message);
      }
    },
    [currentTask?.orderId, currentTask?.contactName, receiverOrContactName, fetchJobs]
  );

  const handleWaybillSignatureSaved = useCallback(
    (orderId: string, target: 'driver' | 'receiver', sigDataUrl: string) => {
      setSelectedWaybillOrder((prev: any) =>
        prev && prev.id === orderId
          ? {
              ...prev,
              ...(target === 'driver' ? { driverSignature: sigDataUrl } : { receiverSignature: sigDataUrl }),
            }
          : prev
      );
      if (target === 'receiver' && currentTask?.orderId === orderId) {
        setPodSignatureUri(sigDataUrl);
      }
      void fetchJobs(true);
    },
    [currentTask?.orderId, fetchJobs]
  );

  const handleOpenWaybill = useCallback(
    (taskOrOrder: any) => {
      const freshestOrder = resolveOrderForWaybill(
        jobs,
        taskOrOrder,
        currentTask?.orderId ?? null,
        podSignatureUri
      );
      setSelectedWaybillOrder(freshestOrder);
      setWaybillModalVisible(true);
    },
    [jobs, currentTask?.orderId, podSignatureUri]
  );

  const handleOpenWaybillCallback = useCallback(
    (order: any) => {
      handleOpenWaybill(order);
    },
    [handleOpenWaybill]
  );

  const handleOpenOrderProofs = useCallback(
    (order: any) => {
      const freshestOrder = resolveOrderForWaybill(jobs, order);
      setOrderProofsTarget(freshestOrder);
    },
    [jobs]
  );

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, 16) + 8,
            paddingBottom: Math.max(insets.bottom, 16) + 24,
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#0A84FF"
          />
        }
      >
        {/* ── DRIVER STATUS INSET GROUP ── */}
        <View style={styles.iosGroupedCard}>
          <View style={styles.driverRow}>
            <View style={styles.driverAvatar}>
              <AppleSymbol
                iosName="person.fill"
                fallbackName="person"
                size={18}
                color="#0A84FF"
              />
            </View>
            <View style={styles.driverInfo}>
              <View style={styles.driverNameLine}>
                <Text style={styles.driverName}>
                  {driver?.firstName || 'Assigned'} {driver?.lastName || 'Driver'}
                </Text>
                <View style={styles.statusPill}>
                  <View style={styles.statusDot} />
                  <Text style={styles.statusText}>ON DUTY</Text>
                </View>
              </View>
              <View style={styles.driverSubLine}>
                <Text style={styles.driverSubtitle}>
                  {driver?.primaryVehicle?.licensePlate
                    ? `Assigned Truck: ${driver.primaryVehicle.licensePlate}`
                    : 'Active Fleet Duty'}
                </Text>
                <View style={styles.gpsStatusPill}>
                  <AppleSymbol
                    iosName={isTracking ? 'location.fill' : 'location.slash'}
                    fallbackName={isTracking ? 'location' : 'location-outline'}
                    size={10}
                    color={isTracking ? '#30D158' : '#8E8E93'}
                  />
                  <Text style={[styles.gpsStatusText, { color: isTracking ? '#30D158' : '#8E8E93' }]}>
                    {isTracking ? 'GPS Active' : 'GPS Idle'}
                  </Text>
                </View>
              </View>
            </View>
            <View style={styles.headerActionGroup}>
              <TouchableOpacity
                onPress={onRefresh}
                disabled={refreshing}
                style={styles.refreshBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityLabel="Refresh jobs"
              >
                {refreshing ? (
                  <ActivityIndicator size="small" color="#0A84FF" />
                ) : (
                  <AppleSymbol
                    iosName="arrow.clockwise"
                    fallbackName="sync"
                    size={16}
                    color="#8E8E93"
                  />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleLogoutPress}
                style={styles.logoutBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Log out"
              >
                <AppleSymbol
                  iosName="rectangle.portrait.and.arrow.right"
                  fallbackName="log-out-outline"
                  size={14}
                  color="#FF453A"
                />
                <Text style={styles.logoutBtnText}>Logout</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* ── ASSIGNED VEHICLE & MAINTENANCE STATUS CARD ── */}
        {driver?.primaryVehicle && (
          <TouchableOpacity
            style={styles.vehicleQuickBanner}
            onPress={() => router.push('/(tabs)/maintenance' as any)}
            activeOpacity={0.8}
          >
            <View style={styles.vehicleQuickIconWrap}>
              <AppleSymbol
                iosName="wrench.and.screwdriver.fill"
                fallbackName="construct"
                size={16}
                color="#0A84FF"
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={styles.vehicleQuickTitle} numberOfLines={1}>
                  {driver.primaryVehicle.make} {driver.primaryVehicle.model}
                </Text>
                <View style={styles.vehiclePlatePill}>
                  <Text style={styles.vehiclePlatePillText}>{driver.primaryVehicle.licensePlate}</Text>
                </View>
              </View>
              <Text style={styles.vehicleQuickSub} numberOfLines={1}>
                {(driver.primaryVehicle.currentOdometerKm || 0).toLocaleString()} km · Pre-Trip Inspection & Vehicle Health
              </Text>
            </View>
            <View style={styles.vehicleQuickChevron}>
              <AppleSymbol iosName="chevron.right" fallbackName="chevron-forward" size={14} color="#71717a" />
            </View>
          </TouchableOpacity>
        )}

        {loading ? (
          <View style={styles.centerLoading}>
            <ActivityIndicator size="large" color="#0A84FF" />
            <Text style={styles.loadingText}>Fetching route & stops…</Text>
          </View>
        ) : currentTask ? (
          /* ── THE SINGLE IMMEDIATE NEXT TASK (iOS INSET GROUP) ── */
          <View style={styles.sectionWrap}>
            <Text style={styles.iosSectionHeader}>CURRENT TASK</Text>

            <View style={styles.iosGroupedCard}>
              {/* Task Header Banner */}
              <View style={styles.taskBannerRow}>
                <View
                  style={[
                    styles.taskTypeBadge,
                    {
                      backgroundColor: currentTask.isPickup
                        ? 'rgba(48, 209, 88, 0.18)'
                        : 'rgba(10, 132, 255, 0.18)',
                    },
                  ]}
                >
                  <AppleSymbol
                    iosName={
                      currentTask.isPickup
                        ? 'arrow.down.circle.fill'
                        : 'checkmark.seal.fill'
                    }
                    fallbackName={
                      currentTask.isPickup ? 'arrow-down-circle' : 'checkmark-circle'
                    }
                    size={14}
                    color={currentTask.isPickup ? '#30D158' : '#0A84FF'}
                  />
                  <Text
                    style={[
                      styles.taskTypeText,
                      { color: currentTask.isPickup ? '#30D158' : '#0A84FF' },
                    ]}
                  >
                    {currentTask.taskTitle.toUpperCase()}
                  </Text>
                </View>
                <Text style={styles.sequenceText}>
                  Stop {currentTask.sequence} of {currentTask.totalStops}
                </Text>
              </View>

              {/* Main Address Block */}
              <View style={styles.addressBlock}>
                <Text style={styles.customerName}>{currentTask.customerName}</Text>
                <Text style={styles.addressText}>{currentTask.address}</Text>
                {currentTask.city && (
                  <Text style={styles.cityText}>{currentTask.city}, Saudi Arabia</Text>
                )}
                <Text style={styles.trackingNo}>Order #{currentTask.trackingNumber}</Text>
              </View>

              {/* Scheduled Time Cell */}
              <View style={styles.cellDivider} />
              <View style={styles.cellRow}>
                <AppleSymbol
                  iosName="clock.fill"
                  fallbackName="time-outline"
                  size={15}
                  color="#FF9F0A"
                />
                <Text style={styles.cellLabel}>
                  {currentTask.scheduledDate
                    ? `Scheduled: ${new Date(currentTask.scheduledDate).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`
                    : 'Priority Dispatch · Immediate'}
                </Text>
              </View>

              {/* Instructions if available */}
              {currentTask.instructions && (
                <>
                  <View style={styles.cellDivider} />
                  <View style={styles.cellRow}>
                    <AppleSymbol
                      iosName="info.circle.fill"
                      fallbackName="information-circle"
                      size={15}
                      color="#64D2FF"
                    />
                    <Text style={styles.cellLabel}>{currentTask.instructions}</Text>
                  </View>
                </>
              )}

              {/* Contact Cell */}
              {currentTask.contactName && (
                <>
                  <View style={styles.cellDivider} />
                  <View style={styles.contactCellRow}>
                    <View style={styles.contactLeft}>
                      <AppleSymbol
                        iosName="person.crop.circle.fill"
                        fallbackName="person-circle-outline"
                        size={22}
                        color="#8E8E93"
                      />
                      <View>
                        <Text style={styles.contactName}>{currentTask.contactName}</Text>
                        <Text style={styles.contactSub}>Site Contact</Text>
                      </View>
                    </View>
                    {currentTask.contactPhone && (
                      <TouchableOpacity
                        style={styles.callPill}
                        onPress={() => callPhoneNumber(currentTask.contactPhone!)}
                      >
                        <AppleSymbol iosName="phone.fill" fallbackName="call" size={13} color="#FFFFFF" />
                        <Text style={styles.callPillText}>Call</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </>
              )}

              {/* Cargo Specs Badges */}
              {(currentTask.cargoDescription || currentTask.weightKg || currentTask.pallets || currentTask.driverTa) && (
                <>
                  <View style={styles.cellDivider} />
                  <View style={styles.specsRow}>
                    {currentTask.cargoDescription && (
                      <View style={styles.specChip}>
                        <Text style={styles.specChipText}>{currentTask.cargoDescription}</Text>
                      </View>
                    )}
                    {currentTask.weightKg && (
                      <View style={styles.specChip}>
                        <Text style={styles.specChipText}>{currentTask.weightKg} KG</Text>
                      </View>
                    )}
                    {currentTask.pallets && (
                      <View style={styles.specChip}>
                        <Text style={styles.specChipText}>{currentTask.pallets} Pallets</Text>
                      </View>
                    )}
                    {currentTask.driverTa && (
                      <View style={[styles.specChip, { backgroundColor: 'rgba(255, 159, 10, 0.16)' }]}>
                        <Text style={[styles.specChipText, { color: '#FF9F0A' }]}>
                          +{currentTask.driverTa} SAR TA
                        </Text>
                      </View>
                    )}
                  </View>
                </>
              )}

              {/* Official Waybill / Consignment Note Row */}
              <TouchableOpacity
                style={styles.waybillTriggerRow}
                onPress={() => handleOpenWaybill(currentTask)}
                activeOpacity={0.8}
              >
                <View style={styles.waybillTriggerLeft}>
                  <View style={styles.waybillIconPill}>
                    <AppleSymbol iosName="doc.text.fill" fallbackName="document-text" size={15} color="#FFFFFF" />
                  </View>
                  <View>
                    <Text style={styles.waybillTriggerTitle}>Official Waybill / قسيمة بضاعة</Text>
                    <Text style={styles.waybillTriggerSub}>Consignment note · Print, sign & view A4 doc</Text>
                  </View>
                </View>
                <AppleSymbol iosName="chevron.right" fallbackName="chevron-forward" size={14} color="#c49a2c" />
              </TouchableOpacity>

              {/* Direct Handwritten Signature Row */}
              <TouchableOpacity
                style={[
                  styles.homeSignatureTriggerRow,
                  effectiveTaskSignature && styles.homeSignatureTriggerRowSuccess,
                ]}
                onPress={() => {
                  Keyboard.dismiss();
                  setPodSignatureModalVisible(true);
                }}
                activeOpacity={0.8}
              >
                <View style={styles.homeSignatureLeft}>
                  <View style={[styles.homeSignatureIconPill, effectiveTaskSignature && styles.homeSignatureIconPillSuccess]}>
                    <AppleSymbol
                      iosName={effectiveTaskSignature ? "checkmark.seal.fill" : "pencil.tip.crop.circle.badge.plus"}
                      fallbackName={effectiveTaskSignature ? "checkmark" : "pencil"}
                      size={16}
                      color="#FFFFFF"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.homeSignatureTitle, effectiveTaskSignature && { color: MinimalTheme.success }]}>
                      {effectiveTaskSignature ? 'Handwritten Signature Captured ✓' : 'Add Signature · توقيع الاستلام'}
                    </Text>
                    <Text style={styles.homeSignatureSub}>
                      {effectiveTaskSignature ? 'Tap to view or re-draw signature' : 'Customer or receiver signs on screen with finger'}
                    </Text>
                  </View>
                </View>
                {effectiveTaskSignature ? (
                  <View style={styles.homeSignatureThumbWrap}>
                    <SignatureImage signature={effectiveTaskSignature} style={styles.homeSignatureThumb} />
                  </View>
                ) : (
                  <View style={styles.homeSignatureActionTag}>
                    <Text style={styles.homeSignatureActionTagText}>Sign Now ✍</Text>
                  </View>
                )}
              </TouchableOpacity>

              {/* ── 2 BIG iOS ACTION BUTTONS ── */}
              <View style={styles.buttonStack}>
                {/* 1. Navigate Button */}
                <TouchableOpacity
                  style={styles.iosPrimaryButton}
                  onPress={() => handleStartNavigation(currentTask)}
                  activeOpacity={0.8}
                >
                  <AppleSymbol
                    iosName="arrow.triangle.turn.up.right.diamond.fill"
                    fallbackName="navigate"
                    size={18}
                    color="#FFFFFF"
                  />
                  <Text style={styles.iosPrimaryButtonText}>Navigate to Stop</Text>
                </TouchableOpacity>

                {/* 2. Complete Task Button */}
                <TouchableOpacity
                  style={[
                    styles.iosSecondaryButton,
                    {
                      backgroundColor: currentTask.isPickup
                        ? '#30D158'
                        : '#0A84FF',
                    },
                    isVerifyingLocation && { opacity: 0.7 },
                  ]}
                  onPress={() => handleOpenCompletionModal(currentTask)}
                  disabled={isVerifyingLocation}
                  activeOpacity={0.8}
                >
                  {isVerifyingLocation ? (
                    <>
                      <ActivityIndicator color="#FFFFFF" size="small" />
                      <Text style={styles.iosSecondaryButtonText}>
                        Verifying 1km Geofence...
                      </Text>
                    </>
                  ) : (
                    <>
                      <AppleSymbol
                        iosName="checkmark.circle.fill"
                        fallbackName="checkmark-done-circle"
                        size={18}
                        color="#FFFFFF"
                      />
                      <Text style={styles.iosSecondaryButtonText}>
                        {currentTask.isPickup
                          ? 'Complete Pickup'
                          : currentTask.isDropoff
                          ? 'Complete Delivery (POD)'
                          : 'Complete Stop'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {/* ── UPCOMING STOPS QUEUE ── */}
            {upcomingTasks.length > 0 && (
              <View style={{ marginTop: 24 }}>
                <Text style={styles.iosSectionHeader}>
                  NEXT IN QUEUE ({upcomingTasks.length})
                </Text>
                <View style={styles.iosGroupedCard}>
                  {upcomingTasks.map((t, idx) => (
                    <React.Fragment key={t.id || idx}>
                      {idx > 0 && <View style={styles.cellDivider} />}
                      <View style={styles.queueRow}>
                        <View style={styles.queueIndexBadge}>
                          <Text style={styles.queueIndexText}>{idx + 2}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.queueTitleRow}>
                            <Text style={styles.queueTaskTitle}>{t.taskTitle}</Text>
                            <Text style={styles.queueOrderNo}>#{t.trackingNumber}</Text>
                          </View>
                          <Text style={styles.queueAddress} numberOfLines={1}>
                            {t.address}
                          </Text>
                        </View>
                        <AppleSymbol
                          iosName="chevron.right"
                          fallbackName="chevron-forward"
                          size={14}
                          color="#3C3C43"
                        />
                      </View>
                    </React.Fragment>
                  ))}
                </View>
              </View>
            )}
          </View>
        ) : (
          /* ── CELEBRATION / ALL TASKS COMPLETED ── */
          <View style={[styles.iosGroupedCard, styles.emptyCard]}>
            <AppleSymbol
              iosName="checkmark.seal.fill"
              fallbackName="shield-checkmark"
              size={48}
              color="#30D158"
            />
            <Text style={styles.emptyTitle}>All Tasks Completed!</Text>
            <Text style={styles.emptySub}>
              You have completed all active stops for your assigned orders.
            </Text>
            <TouchableOpacity style={styles.iosPrimaryButton} onPress={() => { void fetchJobs(true); }}>
              <Text style={styles.iosPrimaryButtonText}>Check for New Dispatches</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── ALL ASSIGNED ORDERS INSET ACCORDION ── */}
        <View style={{ marginTop: 24 }}>
          <Text style={styles.iosSectionHeader}>ALL ASSIGNED MANIFESTS</Text>
          <View style={styles.iosGroupedCard}>
            <TouchableOpacity
              style={styles.manifestHeaderRow}
              onPress={() => setShowAllJobs(!showAllJobs)}
              activeOpacity={0.7}
            >
              <View style={styles.manifestHeaderLeft}>
                <AppleSymbol
                  iosName="tray.full.fill"
                  fallbackName="file-tray-full-outline"
                  size={18}
                  color="#8E8E93"
                />
                <Text style={styles.manifestHeaderText}>
                  {showAllJobs ? 'Hide Manifest Orders' : `View All Orders (${jobs.length})`}
                </Text>
              </View>
              <AppleSymbol
                iosName={showAllJobs ? 'chevron.up' : 'chevron.down'}
                fallbackName={showAllJobs ? 'chevron-up' : 'chevron-down'}
                size={14}
                color="#8E8E93"
              />
            </TouchableOpacity>

            {showAllJobs && (
              <View style={styles.manifestBody}>
                {/* iOS Segmented Control */}
                <View style={styles.segmentedControl}>
                  {(['ACTIVE', 'ALL', 'DELIVERED'] as const).map((filter) => (
                    <TouchableOpacity
                      key={filter}
                      style={[
                        styles.segmentButton,
                        jobListFilter === filter && styles.segmentButtonActive,
                      ]}
                      onPress={() => setJobListFilter(filter)}
                    >
                      <Text
                        style={[
                          styles.segmentButtonText,
                          jobListFilter === filter && styles.segmentButtonTextActive,
                        ]}
                      >
                        {filter === 'ACTIVE'
                          ? 'Active'
                          : filter === 'DELIVERED'
                          ? 'Completed'
                          : 'All'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {filteredJobs.length === 0 ? (
                  <Text style={styles.emptyListText}>No orders found in this view.</Text>
                ) : (
                  <FlatList
                    data={filteredJobs}
                    keyExtractor={(item) => item.id}
                    scrollEnabled={false}
                    initialNumToRender={10}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    ItemSeparatorComponent={() => <View style={styles.cellDivider} />}
                    renderItem={({ item }) => (
                      <ManifestOrderRow
                        item={item}
                        onOpenWaybill={handleOpenWaybillCallback}
                        onOpenProofs={handleOpenOrderProofs}
                      />
                    )}
                  />
                )}
              </View>
            )}
          </View>
        </View>

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* ── NAVIGATION TARGET MODAL ── */}
      <Modal visible={navModalVisible} transparent animationType="slide">
        <TouchableWithoutFeedback onPress={() => setNavModalVisible(false)}>
          <View style={styles.modalBackdrop}>
            <TouchableWithoutFeedback onPress={(e) => e.stopPropagation()}>
              <View style={styles.sheetContainer}>
                <View style={styles.sheetGrabberBar} />
                <Text style={styles.sheetTitle}>Start Navigation</Text>
                <Text style={styles.sheetSubtitle}>{navTarget?.address}</Text>

                <TouchableOpacity
                  style={[styles.iosPrimaryButton, { marginBottom: 10 }]}
                  onPress={handleLaunchGoogleMaps}
                >
                  <AppleSymbol iosName="map.fill" fallbackName="navigate" size={18} color="#FFFFFF" />
                  <Text style={styles.iosPrimaryButtonText}>Open in Google Maps</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.iosSecondaryButton, { backgroundColor: '#33CCFF' }]}
                  onPress={handleLaunchWaze}
                >
                  <AppleSymbol iosName="location.fill" fallbackName="navigate" size={18} color="#FFFFFF" />
                  <Text style={styles.iosSecondaryButtonText}>Open in Waze</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => setNavModalVisible(false)}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* ── PROOF OF TASK COMPLETION MODAL ── */}
      <Modal visible={proofModalVisible} transparent animationType="slide">
        <TouchableWithoutFeedback onPress={() => setProofModalVisible(false)}>
          <View style={styles.modalBackdrop}>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={{ width: '100%', justifyContent: 'flex-end' }}
            >
              <TouchableWithoutFeedback onPress={(e) => e.stopPropagation()}>
                <View style={styles.sheetContainer}>
                  <View style={styles.sheetGrabberBar} />
                  <Text style={styles.sheetTitle}>
                    {activeTaskToComplete?.isPickup
                      ? 'Confirm Pickup'
                      : activeTaskToComplete?.isDropoff
                      ? 'Delivery POD & Signature'
                      : 'Complete Stop'}
                  </Text>
                  <Text style={styles.sheetSubtitle}>
                    Order #{activeTaskToComplete?.trackingNumber}
                  </Text>

                  {/* 1km Geofence Verification Status Banner */}
                  {activeTaskToComplete?.isPickup && (
                    <View style={styles.geofenceVerifiedCard}>
                      <AppleSymbol
                        iosName="checkmark.shield.fill"
                        fallbackName="shield-checkmark"
                        size={20}
                        color="#30D158"
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.geofenceVerifiedTitle}>
                          Pickup Location Verified
                        </Text>
                        <Text style={styles.geofenceVerifiedSub}>
                          {verifiedLocationInfo?.distanceMeters !== null && verifiedLocationInfo?.distanceMeters !== undefined
                            ? `${verifiedLocationInfo.distanceMeters}m from site · Within 1km buffer`
                            : 'Driver GPS coordinates recorded for audit log'}
                        </Text>
                      </View>
                      <View style={styles.geofencePill}>
                        <Text style={styles.geofencePillText}>1KM OK</Text>
                      </View>
                    </View>
                  )}

                  {/* Photo capture section */}
                  <Text style={styles.inputHeading}>PROOF PHOTO / BILL OF LADING</Text>
                  <View style={styles.photoActionsRow}>
                    <TouchableOpacity
                      style={styles.photoActionButton}
                      onPress={handleTakePhoto}
                      activeOpacity={0.8}
                    >
                      <AppleSymbol iosName="camera.fill" fallbackName="camera" size={16} color="#0A84FF" />
                      <Text style={styles.photoActionText}>Take Camera Photo</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.photoActionButton}
                      onPress={handlePickPhoto}
                      activeOpacity={0.8}
                    >
                      <AppleSymbol iosName="photo.fill" fallbackName="images" size={16} color="#0A84FF" />
                      <Text style={styles.photoActionText}>Photo Library</Text>
                    </TouchableOpacity>
                  </View>

                  {proofPhotoUri && (
                    <View style={styles.previewImageRow}>
                      <ExpoImage
                        source={{ uri: proofPhotoUri }}
                        style={styles.previewThumb}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.previewSuccessText}>Photo attached</Text>
                        <Text style={styles.previewSub}>Ready for upload & dispatch sync</Text>
                      </View>
                      <TouchableOpacity onPress={() => setProofPhotoUri(null)}>
                        <AppleSymbol iosName="trash.fill" fallbackName="trash" size={16} color="#FF453A" />
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Recipient name if delivery */}
                  <Text style={styles.inputHeading}>
                    {activeTaskToComplete?.isDropoff ? 'RECEIVER FULL NAME *' : 'CONTACT / SENDER NAME'}
                  </Text>
                  <TextInput
                    style={styles.iosInput}
                    placeholder="e.g. Abdullah Al-Harbi"
                    placeholderTextColor="#636366"
                    value={receiverOrContactName}
                    onChangeText={setReceiverOrContactName}
                  />

                  {/* Handwritten Signature Section */}
                  <Text style={styles.inputHeading}>
                    {activeTaskToComplete?.isDropoff ? 'RECEIVER HANDWRITTEN SIGNATURE' : 'SENDER / HANDOVER SIGNATURE'}
                  </Text>
                  {podSignatureUri ? (
                    <View style={styles.podSignaturePreviewCard}>
                      <View style={styles.podSignatureHeader}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <AppleSymbol iosName="checkmark.seal.fill" fallbackName="checkmark-circle" size={16} color="#30D158" />
                          <Text style={styles.podSignatureVerifiedText}>Signature Captured</Text>
                        </View>
                        <TouchableOpacity onPress={() => setPodSignatureUri(null)}>
                          <Text style={styles.podSignatureRedrawText}>Clear / Redraw</Text>
                        </TouchableOpacity>
                      </View>
                      <View style={styles.podSignatureCanvasBox}>
                        <SignatureImage signature={podSignatureUri} style={styles.podSignatureImage} />
                      </View>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.podSignatureTriggerBtn}
                      onPress={() => {
                        Keyboard.dismiss();
                        setPodSignatureModalVisible(true);
                      }}
                      activeOpacity={0.8}
                    >
                      <View style={styles.podSignatureIconPill}>
                        <AppleSymbol iosName="signature" fallbackName="pencil" size={16} color="#c49a2c" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.podSignatureTriggerTitle}>Draw Handwritten Signature</Text>
                        <Text style={styles.podSignatureTriggerSub}>Sign on screen with finger or stylus</Text>
                      </View>
                      <AppleSymbol iosName="chevron.right" fallbackName="chevron-forward" size={14} color="#8E8E93" />
                    </TouchableOpacity>
                  )}

                  {/* Remarks / notes */}
                  <Text style={styles.inputHeading}>OPTIONAL NOTES / REMARKS</Text>
                  <TextInput
                    style={[styles.iosInput, { height: 60, textAlignVertical: 'top' }]}
                    placeholder="Condition of goods, seal number, gate notes..."
                    placeholderTextColor="#636366"
                    multiline
                    value={proofNotes}
                    onChangeText={setProofNotes}
                  />

                  {/* Submit button */}
                  <TouchableOpacity
                    style={[
                      styles.iosPrimaryButton,
                      { marginTop: 16 },
                      submittingProof && { opacity: 0.6 },
                    ]}
                    onPress={handleConfirmTaskCompletion}
                    disabled={submittingProof}
                  >
                    {submittingProof ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <>
                        <AppleSymbol
                          iosName="checkmark.circle.fill"
                          fallbackName="checkmark"
                          size={18}
                          color="#FFFFFF"
                        />
                        <Text style={styles.iosPrimaryButtonText}>
                          {activeTaskToComplete?.isPickup
                            ? 'Submit Pickup Proof'
                            : 'Submit Delivery (POD)'}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.cancelButton}
                    onPress={() => setProofModalVisible(false)}
                    disabled={submittingProof}
                  >
                    <Text style={styles.cancelButtonText}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </TouchableWithoutFeedback>
            </KeyboardAvoidingView>
          </View>
        </TouchableWithoutFeedback>

        {/* ── HANDWRITTEN POD SIGNATURE OVERLAY (Inside Completion Modal) ── */}
        <SignaturePadModal
          visible={podSignatureModalVisible}
          onClose={() => setPodSignatureModalVisible(false)}
          onSave={(sigDataUrl) => setPodSignatureUri(sigDataUrl)}
          title={activeTaskToComplete?.isDropoff ? 'Receiver Signature · توقيع المستلم' : 'Handover Signature · توقيع التسليم'}
          subtitle="Customer / Receiver signature acknowledging goods received"
          signerName={receiverOrContactName || undefined}
        />
      </Modal>

      <WaybillModal
        visible={waybillModalVisible}
        onClose={() => setWaybillModalVisible(false)}
        order={selectedWaybillOrder}
        driver={driver}
        onSignatureSaved={handleWaybillSignatureSaved}
      />

      {!proofModalVisible && (
        <SignaturePadModal
          visible={podSignatureModalVisible}
          onClose={() => setPodSignatureModalVisible(false)}
          onSave={handleSaveHomeHandoverSignature}
          title={currentTask?.isDropoff ? 'Receiver Signature · توقيع المستلم' : 'Handover Signature · توقيع التسليم'}
          subtitle="Customer / Receiver signature acknowledging goods received"
          signerName={receiverOrContactName || currentTask?.contactName || undefined}
        />
      )}

      <Modal
        visible={Boolean(orderProofsTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => setOrderProofsTarget(null)}
      >
        <TouchableWithoutFeedback onPress={() => setOrderProofsTarget(null)}>
          <View style={styles.modalBackdrop}>
            <TouchableWithoutFeedback onPress={(e) => e.stopPropagation()}>
              <View style={[styles.sheetContainer, { maxHeight: '88%' }]}>
                <View style={styles.sheetGrabberBar} />
                <Text style={styles.sheetTitle}>
                  Order Proofs #{orderProofsTarget?.trackingNumber || ''}
                </Text>
                <Text style={styles.sheetSubtitle}>
                  Pickup & delivery proof photos and captured signatures
                </Text>

                {orderProofsTarget &&
                  (() => {
                    const proofs = extractMobileOrderProofs(orderProofsTarget.attachmentReferences);
                    return (
                      <ScrollView
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={{ gap: 14, paddingBottom: 16 }}
                      >
                        <View style={styles.orderProofSectionCard}>
                          <Text style={styles.orderProofSectionTitle}>PICKUP PROOF</Text>
                          {proofs.pickupProofs.length > 0 ? (
                            proofs.pickupProofs.map((proof) => (
                              <View key={proof.id} style={styles.orderProofItemWrap}>
                                {proof.photoUrl && (
                                  <StorageImage
                                    uri={proof.photoUrl}
                                    style={styles.orderProofPhoto}
                                    contentFit="cover"
                                  />
                                )}
                                {proof.locationAddress && (
                                  <Text style={styles.orderProofMetaText}>{proof.locationAddress}</Text>
                                )}
                                {proof.timestamp && (
                                  <Text style={styles.orderProofMetaText}>
                                    {new Date(proof.timestamp).toLocaleString()}
                                  </Text>
                                )}
                                {proof.notes && (
                                  <Text style={styles.orderProofNotesText}>{proof.notes}</Text>
                                )}
                              </View>
                            ))
                          ) : (
                            <Text style={styles.orderProofEmptyText}>
                              No pickup proof photo attached.
                            </Text>
                          )}
                        </View>

                        <View style={styles.orderProofSectionCard}>
                          <Text style={styles.orderProofSectionTitle}>DELIVERY PROOF (POD)</Text>
                          {proofs.deliveryProofs.length > 0 ? (
                            proofs.deliveryProofs.map((proof) => (
                              <View key={proof.id} style={styles.orderProofItemWrap}>
                                {proof.photoUrl && (
                                  <StorageImage
                                    uri={proof.photoUrl}
                                    style={styles.orderProofPhoto}
                                    contentFit="cover"
                                  />
                                )}
                                {proof.receiverName && (
                                  <Text style={styles.orderProofMetaText}>
                                    Receiver: {proof.receiverName}
                                  </Text>
                                )}
                                {proof.timestamp && (
                                  <Text style={styles.orderProofMetaText}>
                                    {new Date(proof.timestamp).toLocaleString()}
                                  </Text>
                                )}
                                {proof.notes && (
                                  <Text style={styles.orderProofNotesText}>{proof.notes}</Text>
                                )}
                              </View>
                            ))
                          ) : (
                            <Text style={styles.orderProofEmptyText}>
                              No delivery proof photo attached.
                            </Text>
                          )}
                        </View>

                        {(proofs.driverSignature || proofs.receiverSignature) && (
                          <View style={styles.orderProofSectionCard}>
                            <Text style={styles.orderProofSectionTitle}>SIGNATURES</Text>
                            {proofs.driverSignature && (
                              <View style={styles.orderProofSignatureBox}>
                                <Text style={styles.orderProofMetaText}>Driver Signature</Text>
                                <SignatureImage
                                  signature={proofs.driverSignature}
                                  style={styles.orderProofSignatureImg}
                                />
                              </View>
                            )}
                            {proofs.receiverSignature && (
                              <View style={styles.orderProofSignatureBox}>
                                <Text style={styles.orderProofMetaText}>Receiver Signature</Text>
                                <SignatureImage
                                  signature={proofs.receiverSignature}
                                  style={styles.orderProofSignatureImg}
                                />
                              </View>
                            )}
                          </View>
                        )}
                      </ScrollView>
                    );
                  })()}

                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => setOrderProofsTarget(null)}
                >
                  <Text style={styles.cancelButtonText}>Close</Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: MinimalTheme.background,
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  iosSectionHeader: {
    fontSize: 13,
    fontFamily: Fonts.semibold,
    color: MinimalTheme.textMuted,
    letterSpacing: -0.1,
    marginBottom: 6,
    marginLeft: 16,
    textTransform: 'uppercase',
  },
  iosGroupedCard: {
    borderRadius: MinimalTheme.radiusCard,
    overflow: 'hidden',
    backgroundColor: MinimalTheme.card,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
  },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  driverAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: MinimalTheme.accentSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  driverInfo: {
    flex: 1,
  },
  driverNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  driverName: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    color: MinimalTheme.text,
    letterSpacing: -0.3,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: MinimalTheme.successSubtle,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: MinimalTheme.radiusPill,
  },
  statusDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: MinimalTheme.success,
  },
  statusText: {
    fontSize: 10,
    fontFamily: Fonts.bold,
    color: MinimalTheme.success,
  },
  driverSubLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 3,
    flexWrap: 'wrap',
  },
  driverSubtitle: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: MinimalTheme.textSecondary,
  },
  gpsStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: MinimalTheme.surface,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
  },
  gpsStatusText: {
    fontSize: 10,
    fontFamily: Fonts.semibold,
  },
  headerActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  refreshBtn: {
    padding: 6,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 69, 58, 0.14)',
  },
  logoutBtnText: {
    fontSize: 12,
    fontFamily: Fonts.semibold,
    color: '#FF453A',
  },
  centerLoading: {
    paddingVertical: 80,
    alignItems: 'center',
  },
  loadingText: {
    color: MinimalTheme.textMuted,
    marginTop: 12,
    fontSize: 14,
    fontFamily: Fonts.regular,
  },
  sectionWrap: {
    marginTop: 16,
  },
  taskBannerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  taskTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  taskTypeText: {
    fontSize: 12,
    fontFamily: Fonts.bold,
    letterSpacing: 0.2,
  },
  sequenceText: {
    fontSize: 12,
    fontFamily: Fonts.semibold,
    color: MinimalTheme.textMuted,
  },
  addressBlock: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  customerName: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: MinimalTheme.text,
    letterSpacing: -0.4,
  },
  addressText: {
    fontSize: 15,
    fontFamily: Fonts.regular,
    color: MinimalTheme.text,
    marginTop: 4,
    lineHeight: 20,
  },
  cityText: {
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: MinimalTheme.textSecondary,
    marginTop: 2,
  },
  trackingNo: {
    fontSize: 12,
    fontFamily: Fonts.semibold,
    color: MinimalTheme.accent,
    marginTop: 6,
  },
  cellDivider: {
    height: 1,
    backgroundColor: MinimalTheme.cardBorder,
    marginLeft: 16,
  },
  cellRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  cellLabel: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: MinimalTheme.text,
    flex: 1,
  },
  contactCellRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  contactLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  contactName: {
    fontSize: 14,
    fontFamily: Fonts.semibold,
    color: MinimalTheme.text,
  },
  contactSub: {
    fontSize: 11,
    fontFamily: Fonts.regular,
    color: MinimalTheme.textSecondary,
  },
  callPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: MinimalTheme.success,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: MinimalTheme.radiusPill,
  },
  callPillText: {
    fontSize: 12,
    fontFamily: Fonts.bold,
    color: '#FFFFFF',
  },
  specsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  specChip: {
    backgroundColor: MinimalTheme.surface,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
  },
  specChipText: {
    fontSize: 11,
    fontFamily: Fonts.medium,
    color: MinimalTheme.textSecondary,
  },
  buttonStack: {
    padding: 16,
    gap: 10,
  },
  iosPrimaryButton: {
    height: 50,
    backgroundColor: MinimalTheme.accent,
    borderRadius: MinimalTheme.radiusButton,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  iosPrimaryButtonText: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    color: '#FFFFFF',
  },
  iosSecondaryButton: {
    height: 50,
    borderRadius: MinimalTheme.radiusButton,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  iosSecondaryButtonText: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    color: '#FFFFFF',
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  queueIndexBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: MinimalTheme.surface,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueIndexText: {
    fontSize: 13,
    fontFamily: Fonts.bold,
    color: MinimalTheme.text,
  },
  queueTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  queueTaskTitle: {
    fontSize: 14,
    fontFamily: Fonts.semibold,
    color: MinimalTheme.text,
  },
  queueOrderNo: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    color: MinimalTheme.textMuted,
  },
  queueAddress: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: MinimalTheme.textSecondary,
    marginTop: 2,
  },
  emptyCard: {
    padding: 30,
    alignItems: 'center',
    marginTop: 24,
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: MinimalTheme.text,
    marginTop: 14,
  },
  emptySub: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: MinimalTheme.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
    lineHeight: 20,
  },
  manifestHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  manifestHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  manifestHeaderText: {
    fontSize: 15,
    fontFamily: Fonts.semibold,
    color: MinimalTheme.text,
  },
  manifestBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: MinimalTheme.surface,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
    borderRadius: 9,
    padding: 3,
    marginBottom: 12,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 6,
    alignItems: 'center',
    borderRadius: 7,
  },
  segmentButtonActive: {
    backgroundColor: MinimalTheme.cardBorder,
  },
  segmentButtonText: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    color: MinimalTheme.textMuted,
  },
  segmentButtonTextActive: {
    color: MinimalTheme.text,
    fontFamily: Fonts.bold,
  },
  emptyListText: {
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: MinimalTheme.textMuted,
    textAlign: 'center',
    paddingVertical: 12,
  },
  manifestItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  manifestItemTracking: {
    fontSize: 14,
    fontFamily: Fonts.semibold,
    color: MinimalTheme.text,
  },
  manifestItemCustomer: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: MinimalTheme.textSecondary,
    marginTop: 2,
  },
  manifestStatusBadge: {
    backgroundColor: MinimalTheme.surface,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  manifestStatusText: {
    fontSize: 10,
    fontFamily: Fonts.bold,
    color: MinimalTheme.textSecondary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 24,
    backgroundColor: MinimalTheme.sheetBg,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
  },
  sheetGrabberBar: {
    width: 36,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: MinimalTheme.cardBorder,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetTitle: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: MinimalTheme.text,
    letterSpacing: -0.3,
  },
  sheetSubtitle: {
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: MinimalTheme.textSecondary,
    marginTop: 3,
    marginBottom: 16,
  },
  inputHeading: {
    fontSize: 11,
    fontFamily: Fonts.semibold,
    color: MinimalTheme.textMuted,
    letterSpacing: 0.4,
    marginBottom: 6,
    marginTop: 10,
  },
  photoActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  photoActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: MinimalTheme.surface,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
    paddingVertical: 10,
    borderRadius: MinimalTheme.radiusButton,
  },
  photoActionText: {
    fontSize: 12,
    fontFamily: Fonts.semibold,
    color: MinimalTheme.accent,
  },
  previewImageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: MinimalTheme.successSubtle,
    borderWidth: 1,
    borderColor: 'rgba(48, 209, 88, 0.25)',
    padding: 10,
    borderRadius: 10,
    marginTop: 8,
  },
  previewThumb: {
    width: 44,
    height: 44,
    borderRadius: 6,
  },
  previewSuccessText: {
    fontSize: 12,
    fontFamily: Fonts.bold,
    color: MinimalTheme.success,
  },
  previewSub: {
    fontSize: 11,
    fontFamily: Fonts.regular,
    color: MinimalTheme.textSecondary,
  },
  iosInput: {
    backgroundColor: MinimalTheme.surface,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
    borderRadius: MinimalTheme.radiusInput,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: MinimalTheme.text,
    fontSize: 15,
    fontFamily: Fonts.regular,
  },
  cancelButton: {
    marginTop: 10,
    alignItems: 'center',
    paddingVertical: 8,
  },
  cancelButtonText: {
    fontSize: 15,
    fontFamily: Fonts.semibold,
    color: MinimalTheme.textSecondary,
  },
  geofenceVerifiedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: MinimalTheme.successSubtle,
    borderWidth: 1,
    borderColor: 'rgba(48, 209, 88, 0.25)',
    padding: 12,
    borderRadius: MinimalTheme.radiusCard,
    marginBottom: 16,
  },
  geofenceVerifiedTitle: {
    fontSize: 13,
    fontFamily: Fonts.bold,
    color: MinimalTheme.success,
  },
  geofenceVerifiedSub: {
    fontSize: 11,
    fontFamily: Fonts.regular,
    color: MinimalTheme.textMuted,
    marginTop: 2,
  },
  geofencePill: {
    backgroundColor: 'rgba(48, 209, 88, 0.22)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  geofencePillText: {
    fontSize: 10,
    fontFamily: Fonts.bold,
    color: MinimalTheme.success,
  },
  vehicleQuickBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: MinimalTheme.card,
    borderRadius: MinimalTheme.radiusCard,
    borderWidth: 1,
    borderColor: '#3f3f46',
    padding: 12,
  },
  vehicleQuickIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: 'rgba(10, 132, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehicleQuickTitle: {
    fontFamily: Fonts.bold,
    fontSize: 13,
    color: MinimalTheme.text,
  },
  vehiclePlatePill: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  vehiclePlatePillText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    fontWeight: 'bold',
    color: '#000000',
  },
  vehicleQuickSub: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: MinimalTheme.textSecondary,
    marginTop: 2,
  },
  vehicleQuickChevron: {
    paddingLeft: 4,
  },
  waybillTriggerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(196, 154, 44, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(196, 154, 44, 0.35)',
    borderRadius: MinimalTheme.radiusCard,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
  },
  waybillTriggerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  waybillIconPill: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#c49a2c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waybillTriggerTitle: {
    fontSize: 13,
    fontFamily: Fonts.bold,
    color: '#E5C058',
  },
  waybillTriggerSub: {
    fontSize: 11,
    fontFamily: Fonts.regular,
    color: MinimalTheme.textSecondary,
    marginTop: 1,
  },
  manifestProofMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(48, 209, 88, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(48, 209, 88, 0.35)',
    marginRight: 6,
  },
  manifestProofMiniText: {
    fontSize: 11,
    fontFamily: Fonts.bold,
    color: '#30D158',
  },
  manifestWaybillMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(196, 154, 44, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(196, 154, 44, 0.3)',
    marginRight: 6,
  },
  manifestWaybillMiniText: {
    fontSize: 11,
    fontFamily: Fonts.bold,
    color: '#c49a2c',
  },
  podSignatureTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(196, 154, 44, 0.08)',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(196, 154, 44, 0.4)',
    borderRadius: MinimalTheme.radiusCard,
    padding: 12,
  },
  podSignatureIconPill: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: 'rgba(196, 154, 44, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  podSignatureTriggerTitle: {
    fontSize: 13,
    fontFamily: Fonts.bold,
    color: '#E5C058',
  },
  podSignatureTriggerSub: {
    fontSize: 11,
    fontFamily: Fonts.regular,
    color: MinimalTheme.textSecondary,
    marginTop: 1,
  },
  podSignaturePreviewCard: {
    backgroundColor: MinimalTheme.surface,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
    borderRadius: MinimalTheme.radiusCard,
    padding: 10,
    gap: 8,
  },
  podSignatureHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  podSignatureVerifiedText: {
    fontSize: 12,
    fontFamily: Fonts.bold,
    color: MinimalTheme.success,
  },
  podSignatureRedrawText: {
    fontSize: 12,
    fontFamily: Fonts.bold,
    color: '#FF453A',
  },
  podSignatureCanvasBox: {
    height: 70,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  podSignatureImage: {
    width: '90%',
    height: '90%',
  },
  homeSignatureTriggerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(196, 154, 44, 0.45)',
    borderRadius: MinimalTheme.radiusCard,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
  },
  homeSignatureTriggerRowSuccess: {
    backgroundColor: 'rgba(48, 209, 88, 0.08)',
    borderStyle: 'solid',
    borderColor: 'rgba(48, 209, 88, 0.35)',
  },
  homeSignatureLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  homeSignatureIconPill: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#c49a2c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeSignatureIconPillSuccess: {
    backgroundColor: '#30D158',
  },
  homeSignatureTitle: {
    fontSize: 13,
    fontFamily: Fonts.bold,
    color: '#E5C058',
  },
  homeSignatureSub: {
    fontSize: 11,
    fontFamily: Fonts.regular,
    color: MinimalTheme.textSecondary,
    marginTop: 1,
  },
  homeSignatureThumbWrap: {
    width: 60,
    height: 32,
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    padding: 2,
    overflow: 'hidden',
  },
  homeSignatureThumb: {
    width: '100%',
    height: '100%',
  },
  homeSignatureActionTag: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#c49a2c',
  },
  homeSignatureActionTagText: {
    fontSize: 11,
    fontFamily: Fonts.bold,
    color: '#FFFFFF',
  },
  orderProofSectionCard: {
    backgroundColor: MinimalTheme.surface,
    borderRadius: MinimalTheme.radiusCard,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
    padding: 12,
    gap: 8,
  },
  orderProofSectionTitle: {
    fontSize: 11,
    fontFamily: Fonts.bold,
    color: MinimalTheme.textSecondary,
    letterSpacing: 0.4,
  },
  orderProofItemWrap: {
    gap: 4,
  },
  orderProofPhoto: {
    width: '100%',
    height: 180,
    borderRadius: 10,
    backgroundColor: MinimalTheme.background,
  },
  orderProofMetaText: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    color: MinimalTheme.textSecondary,
  },
  orderProofNotesText: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: MinimalTheme.text,
  },
  orderProofEmptyText: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: MinimalTheme.textMuted,
  },
  orderProofSignatureBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 8,
    gap: 4,
  },
  orderProofSignatureImg: {
    width: '100%',
    height: 54,
  },
});
