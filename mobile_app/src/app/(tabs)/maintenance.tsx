import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  TextInput,
  Alert,
  Modal,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import * as ImagePicker from 'expo-image-picker';
import { api } from '@/services/api';
import { AppleSymbol } from '@/components/glass/AppleSymbol';
import { Fonts, MinimalTheme } from '@/constants/theme';

interface VehicleDetails {
  id: string;
  fleetNumber: string;
  make: string;
  model: string;
  year?: number | null;
  color?: string | null;
  vehicleType: string;
  status: string;
  photoUrl?: string | null;
  licensePlate: string;
  currentOdometerKm: number;
  lastOdometerUpdate?: string | null;
  fuelType?: string;
  tankCapacityLiters?: number | null;
  transmissionType?: string | null;
  capacity?: number | null;
  istimaraExpiry?: string | null;
  nextMvpiDate?: string | null;
  mvpiResult?: string | null;
  insuranceExpiryDate?: string | null;
  insuranceProvider?: string | null;
  tgaOperationCardExpiry?: string | null;
  nextServiceDueKm?: number | null;
  nextServiceDueDate?: string | null;
  oilChangeKm?: number | null;
  tireChangeKm?: number | null;
}

interface MaintenanceHealth {
  kmUntilService: number | null;
  daysUntilService: number | null;
  isServiceDue: boolean;
  isIstimaraExpiring: boolean;
  isMvpiExpiring: boolean;
  activeMaintenanceCount: number;
  lastInspectionDate?: string | null;
  lastInspectionResult?: string | null;
}

interface MaintenanceRecordItem {
  id: string;
  type: string;
  status: string;
  title: string;
  description?: string | null;
  scheduledDate?: string | null;
  completedDate?: string | null;
  odometerAtService?: number | null;
  totalCostSar?: number | null;
  vendor?: string | null;
  partsReplaced?: string | null;
  notes?: string | null;
  createdAt: string;
}

interface InspectionItem {
  id: string;
  inspectionType: string;
  inspectedBy?: string | null;
  date: string;
  overallResult: string;
  failReasons?: string | null;
  odometerKm?: number | null;
  notes?: string | null;
}

const CHECKLIST_ITEMS = [
  { id: 'tires', label: 'Tires & Pressure', desc: 'Tread depth, inflation pressure & spare wheel', fallbackIcon: 'disc-outline' as const, sfIcon: 'circle.circle' },
  { id: 'brakes', label: 'Brakes & Air Lines', desc: 'Air pressure gauges, brake response & parking brake', fallbackIcon: 'stop-circle-outline' as const, sfIcon: 'octagon' },
  { id: 'fluids', label: 'Engine Oil & Fluids', desc: 'Oil level, coolant, washer fluid & leak check', fallbackIcon: 'water-outline' as const, sfIcon: 'drop' },
  { id: 'lights', label: 'Lights & Horn', desc: 'Headlights, turn signals, brake lights & horn test', fallbackIcon: 'bulb-outline' as const, sfIcon: 'lightbulb' },
  { id: 'reefer', label: 'Reefer / Cargo Box', desc: 'Temperature setpoint, door seals & load security', fallbackIcon: 'snow-outline' as const, sfIcon: 'snowflake' },
  { id: 'mirrors', label: 'Mirrors & Glass', desc: 'Clean windshield, adjusted mirrors & working wipers', fallbackIcon: 'eye-outline' as const, sfIcon: 'eyeglasses' },
  { id: 'safetyKit', label: 'Safety Equipment', desc: 'Fire extinguisher charged, warning triangle & vest', fallbackIcon: 'shield-checkmark-outline' as const, sfIcon: 'shield' },
];

const ISSUE_CATEGORIES = [
  { key: 'ENGINE', label: 'Engine & Fluids' },
  { key: 'BRAKES', label: 'Brakes & Air System' },
  { key: 'TIRES', label: 'Tires & Alignment' },
  { key: 'REEFER', label: 'Reefer / Temperature' },
  { key: 'ELECTRICAL', label: 'Electrical & Lighting' },
  { key: 'SUSPENSION', label: 'Suspension & Steering' },
  { key: 'CABIN', label: 'Body, Glass & Cabin' },
  { key: 'OTHER', label: 'Other Defect' },
];

export default function MaintenanceScreen() {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasVehicle, setHasVehicle] = useState(false);
  const [vehicle, setVehicle] = useState<VehicleDetails | null>(null);
  const [health, setHealth] = useState<MaintenanceHealth | null>(null);
  const [records, setRecords] = useState<MaintenanceRecordItem[]>([]);
  const [inspections, setInspections] = useState<InspectionItem[]>([]);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'INSPECTION' | 'HISTORY'>('OVERVIEW');

  // Odometer Update Modal
  const [odoModalVisible, setOdoModalVisible] = useState(false);
  const [newOdoValue, setNewOdoValue] = useState('');
  const [updatingOdo, setUpdatingOdo] = useState(false);

  // Defect / Maintenance Report Modal
  const [issueModalVisible, setIssueModalVisible] = useState(false);
  const [issueTitle, setIssueTitle] = useState('');
  const [issueCategory, setIssueCategory] = useState('BRAKES');
  const [issueSeverity, setIssueSeverity] = useState<'ROUTINE' | 'URGENT' | 'CRITICAL'>('URGENT');
  const [issueDescription, setIssueDescription] = useState('');
  const [issueOdo, setIssueOdo] = useState('');
  const [issuePhotoUri, setIssuePhotoUri] = useState<string | null>(null);
  const [submittingIssue, setSubmittingIssue] = useState(false);

  // Pre-Trip Checklist State
  const [inspectionType, setInspectionType] = useState<'PRE_TRIP' | 'POST_TRIP'>('PRE_TRIP');
  const [checklistValues, setChecklistValues] = useState<Record<string, 'PASS' | 'WARN' | 'FAIL'>>({
    tires: 'PASS',
    brakes: 'PASS',
    fluids: 'PASS',
    lights: 'PASS',
    reefer: 'PASS',
    mirrors: 'PASS',
    safetyKit: 'PASS',
  });
  const [inspectionNotes, setInspectionNotes] = useState('');
  const [inspectionOdo, setInspectionOdo] = useState('');
  const [submittingInspection, setSubmittingInspection] = useState(false);

  // Emergency Breakdown Sheet Modal
  const [emergencyModalVisible, setEmergencyModalVisible] = useState(false);

  const fetchVehicleMaintenance = useCallback(async () => {
    try {
      const res = await api.getAssignedVehicle();
      if (res?.hasAssignedVehicle && res.vehicle) {
        setHasVehicle(true);
        setVehicle(res.vehicle);
        setHealth(res.health || null);
        setRecords(res.maintenanceRecords || []);
        setInspections(res.inspections || []);
        if (res.vehicle.currentOdometerKm) {
          setNewOdoValue(String(res.vehicle.currentOdometerKm));
          setIssueOdo(String(res.vehicle.currentOdometerKm));
          setInspectionOdo(String(res.vehicle.currentOdometerKm));
        }
      } else {
        setHasVehicle(false);
        setVehicle(null);
      }
    } catch (err: any) {
      console.warn('Failed to load vehicle maintenance:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchVehicleMaintenance();
  }, [fetchVehicleMaintenance]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchVehicleMaintenance();
  };

  // Submit Odometer Update
  const handleUpdateOdometer = async () => {
    const val = parseFloat(newOdoValue);
    if (isNaN(val) || val <= 0) {
      Alert.alert('Invalid Odometer', 'Please enter a valid odometer reading in kilometers.');
      return;
    }

    setUpdatingOdo(true);
    try {
      await api.updateVehicleOdometer(val);
      Alert.alert('Odometer Updated', `Current odometer logged as ${val.toLocaleString()} km.`);
      setOdoModalVisible(false);
      fetchVehicleMaintenance();
    } catch (err: any) {
      Alert.alert('Update Failed', err.message || 'Could not update odometer.');
    } finally {
      setUpdatingOdo(false);
    }
  };

  // Pick or Capture Defect Photo
  const handlePickPhoto = async (useCamera = false) => {
    try {
      let result;
      if (useCamera) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission Needed', 'Camera permission is required to take a defect photo.');
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          quality: 0.8,
        });
      } else {
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          quality: 0.8,
        });
      }

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setIssuePhotoUri(result.assets[0].uri);
      }
    } catch (err: any) {
      console.warn('Failed to pick photo:', err.message);
    }
  };

  // Submit Defect / Maintenance Report
  const handleSubmitIssue = async () => {
    if (!issueTitle.trim()) {
      Alert.alert('Required Field', 'Please enter a brief issue title.');
      return;
    }

    setSubmittingIssue(true);
    try {
      let uploadedPhotoUrl: string | undefined;
      if (issuePhotoUri) {
        try {
          const uploadRes = await api.uploadFile(
            issuePhotoUri,
            `defect-${Date.now()}.jpg`,
            'image/jpeg',
            'maintenance/photos'
          );
          uploadedPhotoUrl = uploadRes?.url;
        } catch (uploadErr) {
          console.warn('Photo upload failed, continuing with report:', uploadErr);
        }
      }

      await api.reportVehicleMaintenance({
        title: issueTitle.trim(),
        description: issueDescription.trim() || undefined,
        category: issueCategory,
        severity: issueSeverity,
        type: issueSeverity === 'CRITICAL' ? 'EMERGENCY' : 'CORRECTIVE',
        odometerAtService: issueOdo ? parseFloat(issueOdo) : undefined,
        photoUrl: uploadedPhotoUrl,
      });

      Alert.alert(
        'Maintenance Request Submitted',
        'Your report has been logged and sent to fleet dispatch and the workshop.'
      );
      setIssueModalVisible(false);
      setIssueTitle('');
      setIssueDescription('');
      setIssuePhotoUri(null);
      fetchVehicleMaintenance();
    } catch (err: any) {
      Alert.alert('Submission Failed', err.message || 'Could not submit maintenance report.');
    } finally {
      setSubmittingIssue(false);
    }
  };

  // Submit Daily Inspection
  const handleSubmitInspection = async () => {
    const hasFail = Object.values(checklistValues).some(v => v === 'FAIL');
    const hasWarn = Object.values(checklistValues).some(v => v === 'WARN');
    const overallResult = hasFail ? 'FAIL' : hasWarn ? 'WARN' : 'PASS';

    const failReasons = Object.entries(checklistValues)
      .filter(([, val]) => val !== 'PASS')
      .map(([key, val]) => `${key.toUpperCase()}: ${val}`)
      .join(', ');

    setSubmittingInspection(true);
    try {
      await api.submitVehicleInspection({
        inspectionType,
        checklist: checklistValues,
        overallResult,
        failReasons: failReasons || undefined,
        odometerKm: inspectionOdo ? parseFloat(inspectionOdo) : undefined,
        notes: inspectionNotes.trim() || undefined,
      });

      Alert.alert(
        overallResult === 'PASS' ? 'Inspection Passed ✓' : 'Inspection Recorded ⚠️',
        overallResult === 'PASS'
          ? `${inspectionType === 'PRE_TRIP' ? 'Pre-trip' : 'Post-trip'} safety verification passed. Safe driving!`
          : `Items requiring attention noted: ${failReasons}. Alerted fleet maintenance.`
      );
      fetchVehicleMaintenance();
    } catch (err: any) {
      Alert.alert('Failed', err.message || 'Could not save inspection.');
    } finally {
      setSubmittingInspection(false);
    }
  };

  const setAllChecklist = (status: 'PASS' | 'WARN' | 'FAIL') => {
    const updated: Record<string, 'PASS' | 'WARN' | 'FAIL'> = {};
    CHECKLIST_ITEMS.forEach(item => {
      updated[item.id] = status;
    });
    setChecklistValues(updated);
  };

  const formatDate = (d?: string | null) => {
    if (!d) return '—';
    try {
      return new Date(d).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return d;
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, 16) + 8,
            paddingBottom: Math.max(insets.bottom, 16) + 32,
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
        {/* ── Action Header Group ── */}
        <View style={styles.iosGroupedCard}>
          <View style={styles.actionHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>Assigned Vehicle & Maintenance</Text>
              <Text style={styles.actionSub}>Fleet maintenance, safety pre-trips & service log</Text>
            </View>
            <TouchableOpacity
              style={styles.sosButton}
              onPress={() => setEmergencyModalVisible(true)}
              activeOpacity={0.8}
            >
              <AppleSymbol iosName="phone.fill" fallbackName="call" size={12} color="#FFFFFF" />
              <Text style={styles.sosButtonText}>SOS Hotline</Text>
            </TouchableOpacity>
          </View>
        </View>

        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color="#0A84FF" />
            <Text style={styles.loadingText}>Loading assigned vehicle status…</Text>
          </View>
        ) : !hasVehicle || !vehicle ? (
          /* ── Empty State: No Assigned Vehicle ── */
          <View style={[styles.iosGroupedCard, styles.emptyCard]}>
            <View style={styles.emptyIconCircle}>
              <AppleSymbol iosName="truck.box.fill" fallbackName="bus-outline" size={42} color="#8E8E93" />
            </View>
            <Text style={styles.emptyTitle}>No Vehicle Assigned</Text>
            <Text style={styles.emptySub}>
              You do not have a fleet vehicle linked to your driver profile yet. Please contact fleet dispatch to assign your truck.
            </Text>
            <TouchableOpacity
              style={styles.callDispatchBtn}
              onPress={() => Linking.openURL('tel:+966501234567')}
              activeOpacity={0.8}
            >
              <AppleSymbol iosName="phone.fill" fallbackName="call" size={14} color="#FFFFFF" />
              <Text style={styles.callDispatchBtnText}>Call Dispatch Office</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* ── Assigned Vehicle Hero Card ── */}
            <View style={[styles.iosGroupedCard, styles.vehicleHeroCard]}>
              <View style={styles.heroTopRow}>
                <View style={styles.vehicleTypePill}>
                  <Text style={styles.vehicleTypePillText}>{vehicle.vehicleType.replace('_', ' ')}</Text>
                </View>

                <View style={[
                  styles.statusBadge,
                  { backgroundColor: vehicle.status === 'ACTIVE' ? 'rgba(48, 209, 88, 0.15)' : 'rgba(255, 159, 10, 0.15)' }
                ]}>
                  <View style={[
                    styles.statusDot,
                    { backgroundColor: vehicle.status === 'ACTIVE' ? '#30D158' : '#FF9F0A' }
                  ]} />
                  <Text style={[
                    styles.statusBadgeText,
                    { color: vehicle.status === 'ACTIVE' ? '#30D158' : '#FF9F0A' }
                  ]}>
                    {vehicle.status === 'ACTIVE' ? 'ROAD READY' : vehicle.status.replace('_', ' ')}
                  </Text>
                </View>
              </View>

              <View style={styles.heroMainRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.heroMakeModel}>
                    {vehicle.make} {vehicle.model}
                  </Text>
                  <Text style={styles.heroFleetNumber}>
                    Fleet #{vehicle.fleetNumber} {vehicle.year ? `· Model ${vehicle.year}` : ''}
                  </Text>
                </View>

                {/* Stylized Saudi Number Plate */}
                <View style={styles.saudiPlate}>
                  <View style={styles.saudiPlateHeader}>
                    <Text style={styles.saudiPlateCountry}>KSA السعودية</Text>
                  </View>
                  <View style={styles.saudiPlateBody}>
                    <Text style={styles.saudiPlateNumber}>{vehicle.licensePlate}</Text>
                  </View>
                </View>
              </View>

              {/* Action Buttons Row */}
              <View style={styles.heroActionButtonsRow}>
                <TouchableOpacity
                  style={[styles.quickActionButton, styles.quickActionPrimary]}
                  onPress={() => setActiveTab('INSPECTION')}
                  activeOpacity={0.8}
                >
                  <AppleSymbol iosName="checklist" fallbackName="checkbox" size={14} color="#FFFFFF" />
                  <Text style={styles.quickActionPrimaryText}>Daily Pre-Trip</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.quickActionButton, styles.quickActionSecondary]}
                  onPress={() => setIssueModalVisible(true)}
                  activeOpacity={0.8}
                >
                  <AppleSymbol iosName="exclamationmark.triangle.fill" fallbackName="warning" size={14} color="#FF9F0A" />
                  <Text style={styles.quickActionSecondaryText}>Report Issue</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.quickActionButton, styles.quickActionTertiary]}
                  onPress={() => setOdoModalVisible(true)}
                  activeOpacity={0.8}
                >
                  <AppleSymbol iosName="speedometer" fallbackName="speedometer" size={14} color="#0A84FF" />
                  <Text style={styles.quickActionTertiaryText}>Log Km</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* ── Key Telemetry & Service Metrics ── */}
            <View style={styles.metricsGrid}>
              {/* Odometer Metric */}
              <View style={[styles.iosGroupedCard, styles.metricCard]}>
                <View style={styles.metricHeaderRow}>
                  <Text style={styles.metricLabel}>CURRENT ODOMETER</Text>
                  <TouchableOpacity onPress={() => setOdoModalVisible(true)}>
                    <Text style={styles.metricEditLink}>Edit</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.metricValueLarge}>
                  {(vehicle.currentOdometerKm || 0).toLocaleString()} <Text style={styles.metricUnit}>km</Text>
                </Text>
                <Text style={styles.metricSub}>
                  Updated {formatDate(vehicle.lastOdometerUpdate) || 'Recently'}
                </Text>
              </View>

              {/* Service Interval Metric */}
              <View style={[styles.iosGroupedCard, styles.metricCard]}>
                <View style={styles.metricHeaderRow}>
                  <Text style={styles.metricLabel}>NEXT SERVICE DUE</Text>
                  {health?.isServiceDue && (
                    <Text style={[styles.metricEditLink, { color: '#FF453A' }]}>Due Soon</Text>
                  )}
                </View>
                <Text style={[
                  styles.metricValueLarge,
                  { color: health?.isServiceDue ? '#FF9F0A' : '#FAFAFA' }
                ]}>
                  {health?.kmUntilService !== null ? `${health?.kmUntilService.toLocaleString()} km` : 'Scheduled'}
                </Text>
                <Text style={styles.metricSub}>
                  {vehicle.nextServiceDueDate ? `Target: ${formatDate(vehicle.nextServiceDueDate)}` : 'Regular Interval'}
                </Text>
              </View>
            </View>

            {/* ── Segmented Control Bar ── */}
            <View style={styles.tabBarContainer}>
              <TouchableOpacity
                style={[styles.tabBarItem, activeTab === 'OVERVIEW' && styles.tabBarItemActive]}
                onPress={() => setActiveTab('OVERVIEW')}
              >
                <Text style={[styles.tabBarText, activeTab === 'OVERVIEW' && styles.tabBarTextActive]}>
                  Overview
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.tabBarItem, activeTab === 'INSPECTION' && styles.tabBarItemActive]}
                onPress={() => setActiveTab('INSPECTION')}
              >
                <Text style={[styles.tabBarText, activeTab === 'INSPECTION' && styles.tabBarTextActive]}>
                  Safety Checklist
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.tabBarItem, activeTab === 'HISTORY' && styles.tabBarItemActive]}
                onPress={() => setActiveTab('HISTORY')}
              >
                <Text style={[styles.tabBarText, activeTab === 'HISTORY' && styles.tabBarTextActive]}>
                  Work Orders ({records.length})
                </Text>
              </TouchableOpacity>
            </View>

            {/* ── TAB 1: OVERVIEW & COMPLIANCE ── */}
            {activeTab === 'OVERVIEW' && (
              <View style={styles.tabContentSection}>
                {/* Regulatory & Compliance Cards */}
                <Text style={styles.iosSectionHeader}>COMPLIANCE & DOCUMENTS</Text>
                <View style={styles.iosGroupedCard}>
                  <View style={styles.complianceRow}>
                    <View style={styles.complianceIcon}>
                      <AppleSymbol iosName="doc.text.fill" fallbackName="document-text" size={16} color="#0A84FF" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.complianceTitle}>Istimara (Registration)</Text>
                      <Text style={styles.complianceExpiry}>
                        Expires: {formatDate(vehicle.istimaraExpiry)}
                      </Text>
                    </View>
                    <View style={[styles.pillBadge, { backgroundColor: health?.isIstimaraExpiring ? 'rgba(255, 69, 58, 0.15)' : 'rgba(48, 209, 88, 0.15)' }]}>
                      <Text style={[styles.pillBadgeText, { color: health?.isIstimaraExpiring ? '#FF453A' : '#30D158' }]}>
                        {health?.isIstimaraExpiring ? 'Expiring' : 'Valid'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.rowDivider} />

                  <View style={styles.complianceRow}>
                    <View style={styles.complianceIcon}>
                      <AppleSymbol iosName="checkmark.seal.fill" fallbackName="shield-checkmark" size={16} color="#30D158" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.complianceTitle}>MVPI Periodic Inspection (Fahes)</Text>
                      <Text style={styles.complianceExpiry}>
                        Next Due: {formatDate(vehicle.nextMvpiDate)} {vehicle.mvpiResult ? `(${vehicle.mvpiResult})` : ''}
                      </Text>
                    </View>
                    <View style={[styles.pillBadge, { backgroundColor: health?.isMvpiExpiring ? 'rgba(255, 159, 10, 0.15)' : 'rgba(48, 209, 88, 0.15)' }]}>
                      <Text style={[styles.pillBadgeText, { color: health?.isMvpiExpiring ? '#FF9F0A' : '#30D158' }]}>
                        {health?.isMvpiExpiring ? 'Action Due' : 'Passed'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.rowDivider} />

                  <View style={styles.complianceRow}>
                    <View style={styles.complianceIcon}>
                      <AppleSymbol iosName="creditcard.fill" fallbackName="card" size={16} color="#BF5AF2" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.complianceTitle}>TGA Commercial Operation Card</Text>
                      <Text style={styles.complianceExpiry}>
                        Expiry: {formatDate(vehicle.tgaOperationCardExpiry)}
                      </Text>
                    </View>
                    <View style={[styles.pillBadge, { backgroundColor: 'rgba(48, 209, 88, 0.15)' }]}>
                      <Text style={[styles.pillBadgeText, { color: '#30D158' }]}>TGA Active</Text>
                    </View>
                  </View>
                </View>

                {/* Component Wear Targets */}
                <Text style={styles.iosSectionHeader}>COMPONENT INTERVALS</Text>
                <View style={styles.iosGroupedCard}>
                  <View style={styles.componentIntervalRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.componentIntervalTitle}>Next Engine Oil Change</Text>
                      <Text style={styles.componentIntervalSub}>Interval threshold: 10,000 km</Text>
                    </View>
                    <Text style={styles.componentIntervalKm}>
                      {vehicle.oilChangeKm ? `${vehicle.oilChangeKm.toLocaleString()} km` : 'Scheduled'}
                    </Text>
                  </View>

                  <View style={styles.rowDivider} />

                  <View style={styles.componentIntervalRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.componentIntervalTitle}>Tire Rotation / Replacement</Text>
                      <Text style={styles.componentIntervalSub}>Axle alignment & tread inspection</Text>
                    </View>
                    <Text style={styles.componentIntervalKm}>
                      {vehicle.tireChangeKm ? `${vehicle.tireChangeKm.toLocaleString()} km` : 'Scheduled'}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* ── TAB 2: DAILY SAFETY INSPECTION CHECKLIST ── */}
            {activeTab === 'INSPECTION' && (
              <View style={styles.tabContentSection}>
                <View style={styles.iosGroupedCard}>
                  {/* Inspection Mode Switcher */}
                  <View style={styles.inspectionTypeSwitchRow}>
                    <TouchableOpacity
                      style={[styles.inspectionTypeBtn, inspectionType === 'PRE_TRIP' && styles.inspectionTypeBtnActive]}
                      onPress={() => setInspectionType('PRE_TRIP')}
                    >
                      <Text style={[styles.inspectionTypeBtnText, inspectionType === 'PRE_TRIP' && styles.inspectionTypeBtnTextActive]}>
                        Pre-Trip (Departure)
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.inspectionTypeBtn, inspectionType === 'POST_TRIP' && styles.inspectionTypeBtnActive]}
                      onPress={() => setInspectionType('POST_TRIP')}
                    >
                      <Text style={[styles.inspectionTypeBtnText, inspectionType === 'POST_TRIP' && styles.inspectionTypeBtnTextActive]}>
                        Post-Trip (Return)
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.quickPassRow}>
                    <Text style={styles.checklistPrompt}>Verify vehicle safety points before driving:</Text>
                    <TouchableOpacity
                      onPress={() => setAllChecklist('PASS')}
                      style={styles.markAllPassBtn}
                    >
                      <Text style={styles.markAllPassText}>Mark All Pass ✓</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Checklist Items */}
                  {CHECKLIST_ITEMS.map((item, idx) => {
                    const currentVal = checklistValues[item.id] || 'PASS';
                    return (
                      <View key={item.id}>
                        {idx > 0 && <View style={styles.rowDivider} />}
                        <View style={styles.checklistItemRow}>
                          <View style={{ flex: 1, marginRight: 8 }}>
                            <Text style={styles.checkItemTitle}>{item.label}</Text>
                            <Text style={styles.checkItemDesc}>{item.desc}</Text>
                          </View>
                          <View style={styles.passFailButtonGroup}>
                            <TouchableOpacity
                              style={[
                                styles.choiceBtn,
                                currentVal === 'PASS' && styles.choiceBtnPassActive,
                              ]}
                              onPress={() => setChecklistValues(prev => ({ ...prev, [item.id]: 'PASS' }))}
                            >
                              <Text style={[styles.choiceBtnText, currentVal === 'PASS' && styles.choiceBtnPassTextActive]}>
                                Pass
                              </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={[
                                styles.choiceBtn,
                                currentVal === 'WARN' && styles.choiceBtnWarnActive,
                              ]}
                              onPress={() => setChecklistValues(prev => ({ ...prev, [item.id]: 'WARN' }))}
                            >
                              <Text style={[styles.choiceBtnText, currentVal === 'WARN' && styles.choiceBtnWarnTextActive]}>
                                Warn
                              </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={[
                                styles.choiceBtn,
                                currentVal === 'FAIL' && styles.choiceBtnFailActive,
                              ]}
                              onPress={() => setChecklistValues(prev => ({ ...prev, [item.id]: 'FAIL' }))}
                            >
                              <Text style={[styles.choiceBtnText, currentVal === 'FAIL' && styles.choiceBtnFailTextActive]}>
                                Fail
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>
                    );
                  })}

                  <View style={styles.rowDivider} />

                  {/* Inspection Inputs */}
                  <View style={{ paddingVertical: 12 }}>
                    <Text style={styles.inputLabel}>Current Odometer (km)</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="e.g. 142500"
                      placeholderTextColor="#71717a"
                      keyboardType="numeric"
                      value={inspectionOdo}
                      onChangeText={setInspectionOdo}
                    />

                    <Text style={[styles.inputLabel, { marginTop: 12 }]}>Inspector Notes (Optional)</Text>
                    <TextInput
                      style={[styles.textInput, { height: 60 }]}
                      placeholder="Notes regarding tires, cargo lashings, or fluid top-ups..."
                      placeholderTextColor="#71717a"
                      multiline
                      value={inspectionNotes}
                      onChangeText={setInspectionNotes}
                    />

                    <TouchableOpacity
                      style={styles.submitInspectionBtn}
                      onPress={handleSubmitInspection}
                      disabled={submittingInspection}
                      activeOpacity={0.8}
                    >
                      {submittingInspection ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <Text style={styles.submitInspectionBtnText}>
                          Record Safety Verification
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}

            {/* ── TAB 3: WORK ORDERS & SERVICE HISTORY ── */}
            {activeTab === 'HISTORY' && (
              <View style={styles.tabContentSection}>
                <View style={styles.historyActionRow}>
                  <Text style={styles.iosSectionHeader}>WORKSHOP & SERVICE LOG</Text>
                  <TouchableOpacity
                    style={styles.newReportLink}
                    onPress={() => setIssueModalVisible(true)}
                  >
                    <Text style={styles.newReportLinkText}>+ Report Issue</Text>
                  </TouchableOpacity>
                </View>

                {records.length === 0 ? (
                  <View style={[styles.iosGroupedCard, styles.emptyCard]}>
                    <AppleSymbol iosName="wrench.fill" fallbackName="construct" size={36} color="#8E8E93" />
                    <Text style={styles.emptyTitle}>No Maintenance Records</Text>
                    <Text style={styles.emptySub}>
                      All scheduled services and workshop repairs for this vehicle will appear here.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.iosGroupedCard}>
                    {records.map((rec, idx) => (
                      <View key={rec.id}>
                        {idx > 0 && <View style={styles.rowDivider} />}
                        <View style={styles.historyRow}>
                          <View style={styles.historyTopLine}>
                            <View style={styles.historyTypePill}>
                              <Text style={styles.historyTypePillText}>{rec.type}</Text>
                            </View>
                            <View style={[
                              styles.pillBadge,
                              {
                                backgroundColor: rec.status === 'COMPLETED'
                                  ? 'rgba(48, 209, 88, 0.15)'
                                  : rec.status === 'IN_PROGRESS'
                                  ? 'rgba(10, 132, 255, 0.15)'
                                  : 'rgba(255, 159, 10, 0.15)',
                              }
                            ]}>
                              <Text style={[
                                styles.pillBadgeText,
                                {
                                  color: rec.status === 'COMPLETED'
                                    ? '#30D158'
                                    : rec.status === 'IN_PROGRESS'
                                    ? '#0A84FF'
                                    : '#FF9F0A',
                                }
                              ]}>
                                {rec.status}
                              </Text>
                            </View>
                          </View>

                          <Text style={styles.historyTitle}>{rec.title}</Text>
                          {rec.description && (
                            <Text style={styles.historyDesc}>{rec.description}</Text>
                          )}

                          <View style={styles.historyMetaRow}>
                            <Text style={styles.historyMetaText}>
                              📅 {formatDate(rec.completedDate || rec.scheduledDate || rec.createdAt)}
                            </Text>
                            {rec.odometerAtService && (
                              <Text style={styles.historyMetaText}>
                                🛣️ {rec.odometerAtService.toLocaleString()} km
                              </Text>
                            )}
                            {rec.vendor && (
                              <Text style={styles.historyMetaText}>
                                🔧 {rec.vendor}
                              </Text>
                            )}
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* ── MODAL 1: REPORT DEFECT / MAINTENANCE REQUEST ── */}
      <Modal
        visible={issueModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setIssueModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <TouchableWithoutFeedback onPress={() => setIssueModalVisible(false)}>
            <View style={styles.modalBackdrop} />
          </TouchableWithoutFeedback>

          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Report Vehicle Defect</Text>
              <TouchableOpacity onPress={() => setIssueModalVisible(false)}>
                <AppleSymbol iosName="xmark.circle.fill" fallbackName="close-circle" size={24} color="#8E8E93" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 440 }}>
              {/* Severity Selector */}
              <Text style={styles.inputLabel}>Severity Level</Text>
              <View style={styles.severityRow}>
                {(['ROUTINE', 'URGENT', 'CRITICAL'] as const).map(sev => (
                  <TouchableOpacity
                    key={sev}
                    style={[
                      styles.severityBtn,
                      issueSeverity === sev && (
                        sev === 'CRITICAL'
                          ? styles.sevCriticalActive
                          : sev === 'URGENT'
                          ? styles.sevUrgentActive
                          : styles.sevRoutineActive
                      ),
                    ]}
                    onPress={() => setIssueSeverity(sev)}
                  >
                    <Text style={[
                      styles.severityBtnText,
                      issueSeverity === sev && styles.severityBtnTextActive,
                    ]}>
                      {sev === 'CRITICAL' ? '⚠️ Critical' : sev === 'URGENT' ? 'Urgent' : 'Routine'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Category */}
              <Text style={styles.inputLabel}>Component Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catScroll}>
                {ISSUE_CATEGORIES.map(cat => (
                  <TouchableOpacity
                    key={cat.key}
                    style={[styles.catPill, issueCategory === cat.key && styles.catPillActive]}
                    onPress={() => setIssueCategory(cat.key)}
                  >
                    <Text style={[styles.catPillText, issueCategory === cat.key && styles.catPillTextActive]}>
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Issue Title */}
              <Text style={styles.inputLabel}>Issue Title *</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. Brake squeal on heavy load"
                placeholderTextColor="#71717a"
                value={issueTitle}
                onChangeText={setIssueTitle}
              />

              {/* Description */}
              <Text style={styles.inputLabel}>Details & Symptoms</Text>
              <TextInput
                style={[styles.textInput, { height: 75 }]}
                placeholder="Describe when the issue happens, noise, temperature, or warning lights..."
                placeholderTextColor="#71717a"
                multiline
                value={issueDescription}
                onChangeText={setIssueDescription}
              />

              {/* Odometer */}
              <Text style={styles.inputLabel}>Current Odometer (km)</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. 142500"
                placeholderTextColor="#71717a"
                keyboardType="numeric"
                value={issueOdo}
                onChangeText={setIssueOdo}
              />

              {/* Photo Proof */}
              <Text style={styles.inputLabel}>Attach Photo / Warning Light (Optional)</Text>
              {issuePhotoUri ? (
                <View style={styles.photoPreviewWrapper}>
                  <ExpoImage
                    source={{ uri: issuePhotoUri }}
                    style={styles.photoPreview}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                  />
                  <TouchableOpacity
                    style={styles.removePhotoBtn}
                    onPress={() => setIssuePhotoUri(null)}
                  >
                    <AppleSymbol iosName="xmark" fallbackName="close" size={14} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.photoButtonsRow}>
                  <TouchableOpacity
                    style={styles.photoActionBtn}
                    onPress={() => handlePickPhoto(true)}
                  >
                    <AppleSymbol iosName="camera.fill" fallbackName="camera" size={16} color="#0A84FF" />
                    <Text style={styles.photoActionBtnText}>Take Camera Photo</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.photoActionBtn}
                    onPress={() => handlePickPhoto(false)}
                  >
                    <AppleSymbol iosName="photo.fill" fallbackName="images" size={16} color="#0A84FF" />
                    <Text style={styles.photoActionBtnText}>Choose Library</Text>
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>

            <TouchableOpacity
              style={styles.modalSubmitBtn}
              onPress={handleSubmitIssue}
              disabled={submittingIssue}
              activeOpacity={0.8}
            >
              {submittingIssue ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.modalSubmitBtnText}>Submit Defect Report</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── MODAL 2: UPDATE ODOMETER ── */}
      <Modal
        visible={odoModalVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setOdoModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <TouchableWithoutFeedback onPress={() => setOdoModalVisible(false)}>
            <View style={styles.modalBackdrop} />
          </TouchableWithoutFeedback>

          <View style={styles.odoModalCard}>
            <Text style={styles.modalTitle}>Update Vehicle Odometer</Text>
            <Text style={styles.modalSub}>
              Enter the exact odometer reading shown on your dashboard cluster.
            </Text>

            <View style={styles.odoInputWrapper}>
              <TextInput
                style={styles.odoTextInput}
                placeholder="142500"
                placeholderTextColor="#71717a"
                keyboardType="numeric"
                value={newOdoValue}
                onChangeText={setNewOdoValue}
                autoFocus
              />
              <Text style={styles.odoInputUnit}>KM</Text>
            </View>

            <View style={styles.modalButtonRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setOdoModalVisible(false)}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleUpdateOdometer}
                disabled={updatingOdo}
              >
                {updatingOdo ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.modalConfirmBtnText}>Save Odometer</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── MODAL 3: EMERGENCY ROADSIDE ASSISTANCE ── */}
      <Modal
        visible={emergencyModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setEmergencyModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableWithoutFeedback onPress={() => setEmergencyModalVisible(false)}>
            <View style={styles.modalBackdrop} />
          </TouchableWithoutFeedback>

          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Emergency Assistance & Breakdown</Text>
              <TouchableOpacity onPress={() => setEmergencyModalVisible(false)}>
                <AppleSymbol iosName="xmark.circle.fill" fallbackName="close-circle" size={24} color="#8E8E93" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSub}>
              If your vehicle is broken down or involved in a highway incident, contact assistance directly:
            </Text>

            <View style={styles.emergencyList}>
              <TouchableOpacity
                style={styles.emergencyItem}
                onPress={() => Linking.openURL('tel:+966501234567')}
              >
                <View style={[styles.emergencyIconWrap, { backgroundColor: '#0A84FF' }]}>
                  <AppleSymbol iosName="phone.fill" fallbackName="call" size={18} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.emergencyItemTitle}>Fleet Operations Dispatch</Text>
                  <Text style={styles.emergencyItemSub}>Direct logistics control room (24/7)</Text>
                </View>
                <Text style={styles.emergencyCallPill}>Call</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.emergencyItem}
                onPress={() => Linking.openURL('tel:920000560')}
              >
                <View style={[styles.emergencyIconWrap, { backgroundColor: '#30D158' }]}>
                  <AppleSymbol iosName="car.fill" fallbackName="car" size={18} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.emergencyItemTitle}>Najm Insurance Services</Text>
                  <Text style={styles.emergencyItemSub}>Traffic accident assessment (920000560)</Text>
                </View>
                <Text style={styles.emergencyCallPill}>Call 9200</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.emergencyItem}
                onPress={() => Linking.openURL('tel:993')}
              >
                <View style={[styles.emergencyIconWrap, { backgroundColor: '#FF9F0A' }]}>
                  <AppleSymbol iosName="shield.fill" fallbackName="shield" size={18} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.emergencyItemTitle}>Muroor Highway Traffic Police</Text>
                  <Text style={styles.emergencyItemSub}>Highway patrol & road accidents (993)</Text>
                </View>
                <Text style={styles.emergencyCallPill}>Call 993</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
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
    gap: 14,
  },
  centerContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: MinimalTheme.textSecondary,
  },
  iosGroupedCard: {
    backgroundColor: MinimalTheme.card,
    borderRadius: MinimalTheme.radiusCard,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
    padding: 16,
  },
  actionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionTitle: {
    fontFamily: Fonts.bold,
    fontSize: 17,
    color: MinimalTheme.text,
    letterSpacing: -0.3,
  },
  actionSub: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: MinimalTheme.textSecondary,
    marginTop: 2,
  },
  sosButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FF453A',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: MinimalTheme.radiusPill,
  },
  sosButtonText: {
    fontFamily: Fonts.semibold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  emptyCard: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: MinimalTheme.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontFamily: Fonts.bold,
    fontSize: 16,
    color: MinimalTheme.text,
    marginBottom: 6,
  },
  emptySub: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: MinimalTheme.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  callDispatchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: MinimalTheme.accent,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: MinimalTheme.radiusButton,
  },
  callDispatchBtnText: {
    fontFamily: Fonts.semibold,
    fontSize: 13,
    color: '#FFFFFF',
  },

  /* Hero Vehicle Card */
  vehicleHeroCard: {
    backgroundColor: '#121215',
    borderColor: '#3f3f46',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  vehicleTypePill: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  vehicleTypePillText: {
    fontFamily: Fonts.semibold,
    fontSize: 10,
    color: '#a1a1aa',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusBadgeText: {
    fontFamily: Fonts.bold,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  heroMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 12,
  },
  heroMakeModel: {
    fontFamily: Fonts.extrabold,
    fontSize: 20,
    color: MinimalTheme.text,
    letterSpacing: -0.4,
  },
  heroFleetNumber: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: MinimalTheme.textSecondary,
    marginTop: 2,
  },
  saudiPlate: {
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    borderRadius: 6,
    overflow: 'hidden',
    minWidth: 105,
    backgroundColor: '#FFFFFF',
  },
  saudiPlateHeader: {
    backgroundColor: '#09090b',
    paddingVertical: 1.5,
    alignItems: 'center',
  },
  saudiPlateCountry: {
    fontFamily: Fonts.bold,
    fontSize: 7,
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  saudiPlateBody: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 4,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  saudiPlateNumber: {
    fontFamily: Fonts.mono,
    fontSize: 13,
    fontWeight: 'bold',
    color: '#000000',
    letterSpacing: 1,
  },
  heroActionButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: MinimalTheme.cardBorder,
    paddingTop: 12,
  },
  quickActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: MinimalTheme.radiusButton,
  },
  quickActionPrimary: {
    backgroundColor: MinimalTheme.accent,
  },
  quickActionPrimaryText: {
    fontFamily: Fonts.semibold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  quickActionSecondary: {
    backgroundColor: 'rgba(255, 159, 10, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 159, 10, 0.3)',
  },
  quickActionSecondaryText: {
    fontFamily: Fonts.semibold,
    fontSize: 12,
    color: '#FF9F0A',
  },
  quickActionTertiary: {
    backgroundColor: MinimalTheme.surface,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
  },
  quickActionTertiaryText: {
    fontFamily: Fonts.semibold,
    fontSize: 12,
    color: MinimalTheme.text,
  },

  /* Metrics Grid */
  metricsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  metricCard: {
    flex: 1,
    padding: 14,
  },
  metricHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  metricLabel: {
    fontFamily: Fonts.bold,
    fontSize: 10,
    color: MinimalTheme.textMuted,
    letterSpacing: 0.6,
  },
  metricEditLink: {
    fontFamily: Fonts.semibold,
    fontSize: 11,
    color: MinimalTheme.accent,
  },
  metricValueLarge: {
    fontFamily: Fonts.bold,
    fontSize: 20,
    color: MinimalTheme.text,
    letterSpacing: -0.3,
  },
  metricUnit: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: MinimalTheme.textMuted,
  },
  metricSub: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: MinimalTheme.textSecondary,
    marginTop: 4,
  },

  /* Segmented Bar */
  tabBarContainer: {
    flexDirection: 'row',
    backgroundColor: MinimalTheme.surface,
    borderRadius: 10,
    padding: 3,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
  },
  tabBarItem: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 7,
  },
  tabBarItemActive: {
    backgroundColor: '#27272a',
  },
  tabBarText: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: MinimalTheme.textMuted,
  },
  tabBarTextActive: {
    color: '#FFFFFF',
    fontFamily: Fonts.semibold,
  },

  /* Tab Content */
  tabContentSection: {
    gap: 12,
  },
  iosSectionHeader: {
    fontFamily: Fonts.bold,
    fontSize: 11,
    color: MinimalTheme.textMuted,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginTop: 4,
    marginBottom: 2,
    paddingHorizontal: 4,
  },
  complianceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  complianceIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: MinimalTheme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  complianceTitle: {
    fontFamily: Fonts.semibold,
    fontSize: 13,
    color: MinimalTheme.text,
  },
  complianceExpiry: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: MinimalTheme.textSecondary,
    marginTop: 2,
  },
  pillBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  pillBadgeText: {
    fontFamily: Fonts.bold,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  rowDivider: {
    height: 1,
    backgroundColor: MinimalTheme.cardBorder,
  },
  componentIntervalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  componentIntervalTitle: {
    fontFamily: Fonts.semibold,
    fontSize: 13,
    color: MinimalTheme.text,
  },
  componentIntervalSub: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: MinimalTheme.textSecondary,
    marginTop: 2,
  },
  componentIntervalKm: {
    fontFamily: Fonts.mono,
    fontSize: 13,
    fontWeight: 'bold',
    color: MinimalTheme.text,
  },

  /* Inspection Tab */
  inspectionTypeSwitchRow: {
    flexDirection: 'row',
    backgroundColor: MinimalTheme.surface,
    borderRadius: 8,
    padding: 3,
    marginBottom: 12,
  },
  inspectionTypeBtn: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    borderRadius: 6,
  },
  inspectionTypeBtnActive: {
    backgroundColor: MinimalTheme.card,
  },
  inspectionTypeBtnText: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: MinimalTheme.textMuted,
  },
  inspectionTypeBtnTextActive: {
    fontFamily: Fonts.bold,
    color: MinimalTheme.accent,
  },
  quickPassRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
  },
  checklistPrompt: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: MinimalTheme.textSecondary,
    flex: 1,
  },
  markAllPassBtn: {
    backgroundColor: 'rgba(48, 209, 88, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  markAllPassText: {
    fontFamily: Fonts.semibold,
    fontSize: 11,
    color: '#30D158',
  },
  checklistItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  checkItemTitle: {
    fontFamily: Fonts.semibold,
    fontSize: 13,
    color: MinimalTheme.text,
  },
  checkItemDesc: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: MinimalTheme.textSecondary,
    marginTop: 2,
  },
  passFailButtonGroup: {
    flexDirection: 'row',
    gap: 4,
  },
  choiceBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: MinimalTheme.surface,
  },
  choiceBtnText: {
    fontFamily: Fonts.semibold,
    fontSize: 10,
    color: MinimalTheme.textMuted,
  },
  choiceBtnPassActive: {
    backgroundColor: '#30D158',
  },
  choiceBtnPassTextActive: {
    color: '#000000',
  },
  choiceBtnWarnActive: {
    backgroundColor: '#FF9F0A',
  },
  choiceBtnWarnTextActive: {
    color: '#000000',
  },
  choiceBtnFailActive: {
    backgroundColor: '#FF453A',
  },
  choiceBtnFailTextActive: {
    color: '#FFFFFF',
  },
  inputLabel: {
    fontFamily: Fonts.semibold,
    fontSize: 11,
    color: MinimalTheme.textSecondary,
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: MinimalTheme.surface,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
    borderRadius: MinimalTheme.radiusInput,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: MinimalTheme.text,
    fontFamily: Fonts.regular,
  },
  submitInspectionBtn: {
    backgroundColor: MinimalTheme.accent,
    paddingVertical: 12,
    borderRadius: MinimalTheme.radiusButton,
    alignItems: 'center',
    marginTop: 16,
  },
  submitInspectionBtnText: {
    fontFamily: Fonts.semibold,
    fontSize: 14,
    color: '#FFFFFF',
  },

  /* History Tab */
  historyActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  newReportLink: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  newReportLinkText: {
    fontFamily: Fonts.semibold,
    fontSize: 12,
    color: MinimalTheme.accent,
  },
  historyRow: {
    paddingVertical: 12,
  },
  historyTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  historyTypePill: {
    backgroundColor: MinimalTheme.surface,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  historyTypePillText: {
    fontFamily: Fonts.bold,
    fontSize: 9,
    color: MinimalTheme.textMuted,
    letterSpacing: 0.5,
  },
  historyTitle: {
    fontFamily: Fonts.bold,
    fontSize: 14,
    color: MinimalTheme.text,
  },
  historyDesc: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: MinimalTheme.textSecondary,
    marginTop: 3,
    lineHeight: 16,
  },
  historyMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 8,
  },
  historyMetaText: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: MinimalTheme.textMuted,
  },

  /* Modals */
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
  },
  modalBackdrop: {
    flex: 1,
  },
  modalSheet: {
    backgroundColor: MinimalTheme.sheetBg,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    fontFamily: Fonts.bold,
    fontSize: 17,
    color: MinimalTheme.text,
  },
  modalSub: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: MinimalTheme.textSecondary,
    marginBottom: 14,
    lineHeight: 16,
  },
  severityRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  severityBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: MinimalTheme.surface,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
  },
  sevCriticalActive: {
    backgroundColor: 'rgba(255, 69, 58, 0.2)',
    borderColor: '#FF453A',
  },
  sevUrgentActive: {
    backgroundColor: 'rgba(255, 159, 10, 0.2)',
    borderColor: '#FF9F0A',
  },
  sevRoutineActive: {
    backgroundColor: 'rgba(10, 132, 255, 0.2)',
    borderColor: '#0A84FF',
  },
  severityBtnText: {
    fontFamily: Fonts.semibold,
    fontSize: 11,
    color: MinimalTheme.textMuted,
  },
  severityBtnTextActive: {
    color: MinimalTheme.text,
  },
  catScroll: {
    marginBottom: 14,
  },
  catPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: MinimalTheme.surface,
    marginRight: 6,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
  },
  catPillActive: {
    backgroundColor: MinimalTheme.accent,
    borderColor: MinimalTheme.accent,
  },
  catPillText: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: MinimalTheme.textSecondary,
  },
  catPillTextActive: {
    color: '#FFFFFF',
    fontFamily: Fonts.semibold,
  },
  photoButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  photoActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: MinimalTheme.surface,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
  },
  photoActionBtnText: {
    fontFamily: Fonts.semibold,
    fontSize: 11,
    color: MinimalTheme.accent,
  },
  photoPreviewWrapper: {
    position: 'relative',
    marginBottom: 16,
    borderRadius: 8,
    overflow: 'hidden',
  },
  photoPreview: {
    width: '100%',
    height: 140,
    borderRadius: 8,
  },
  removePhotoBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 12,
    padding: 4,
  },
  modalSubmitBtn: {
    backgroundColor: MinimalTheme.accent,
    paddingVertical: 13,
    borderRadius: MinimalTheme.radiusButton,
    alignItems: 'center',
    marginTop: 10,
  },
  modalSubmitBtnText: {
    fontFamily: Fonts.semibold,
    fontSize: 14,
    color: '#FFFFFF',
  },

  /* Odo Modal */
  odoModalCard: {
    marginHorizontal: 24,
    marginBottom: 'auto',
    marginTop: 'auto',
    backgroundColor: MinimalTheme.card,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
  },
  odoInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MinimalTheme.surface,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 14,
    marginVertical: 14,
  },
  odoTextInput: {
    flex: 1,
    fontFamily: Fonts.mono,
    fontSize: 22,
    color: MinimalTheme.text,
    paddingVertical: 10,
  },
  odoInputUnit: {
    fontFamily: Fonts.bold,
    fontSize: 14,
    color: MinimalTheme.textMuted,
  },
  modalButtonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: MinimalTheme.surface,
  },
  modalCancelBtnText: {
    fontFamily: Fonts.semibold,
    fontSize: 13,
    color: MinimalTheme.textSecondary,
  },
  modalConfirmBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: MinimalTheme.accent,
  },
  modalConfirmBtnText: {
    fontFamily: Fonts.semibold,
    fontSize: 13,
    color: '#FFFFFF',
  },

  /* Emergency Call Sheet */
  emergencyList: {
    gap: 10,
    marginTop: 6,
  },
  emergencyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: MinimalTheme.surface,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: MinimalTheme.cardBorder,
  },
  emergencyIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emergencyItemTitle: {
    fontFamily: Fonts.semibold,
    fontSize: 13,
    color: MinimalTheme.text,
  },
  emergencyItemSub: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: MinimalTheme.textSecondary,
    marginTop: 2,
  },
  emergencyCallPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    fontFamily: Fonts.semibold,
    fontSize: 11,
    color: '#FFFFFF',
  },
});

