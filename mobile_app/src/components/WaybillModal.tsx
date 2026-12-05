import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
  Share,
  Platform,
  Alert,
  TextInput,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/services/api';
import { AppleSymbol } from '@/components/glass/AppleSymbol';
import { SignaturePadModal } from '@/components/SignaturePadModal';
import { SignatureImage } from '@/components/SignatureImage';
import {
  buildWaybillStateFromOrder,
  type WaybillDriverInput,
  type WaybillOrderInput,
} from '@/utils/waybill';

export interface WaybillProps {
  visible: boolean;
  onClose: () => void;
  order: WaybillOrderInput | null;
  driver?: WaybillDriverInput | null;
  onSignatureSaved?: (orderId: string, target: 'driver' | 'receiver', signatureData: string) => void;
}

export function WaybillModal({ visible, onClose, order, driver, onSignatureSaved }: WaybillProps) {
  const insets = useSafeAreaInsets();
  const [isEditing, setIsEditing] = useState(false);

  const initialSheetState = buildWaybillStateFromOrder(order, driver);

  const [serialNo, setSerialNo] = useState(initialSheetState.serialNo);
  const [waybillDate, setWaybillDate] = useState(initialSheetState.waybillDate);
  const [origin, setOrigin] = useState(initialSheetState.origin);
  const [destination, setDestination] = useState(initialSheetState.destination);
  const [customer, setCustomer] = useState(initialSheetState.customer);
  const [deliveryAddress, setDeliveryAddress] = useState(initialSheetState.deliveryAddress);
  const [vehicleName, setVehicleName] = useState(initialSheetState.vehicleName);
  const [idNumber, setIdNumber] = useState(initialSheetState.idNumber);
  const [driverName, setDriverName] = useState(initialSheetState.driverName);
  const [mobileNumber, setMobileNumber] = useState(initialSheetState.mobileNumber);
  const [truckNo, setTruckNo] = useState(initialSheetState.truckNo);
  const [cargoDesc, setCargoDesc] = useState(initialSheetState.cargoDesc);
  const [quantity, setQuantity] = useState(initialSheetState.quantity);
  const [weight, setWeight] = useState(initialSheetState.weight);
  const [requestedByName, setRequestedByName] = useState(initialSheetState.requestedByName);
  const [requestedByPhone, setRequestedByPhone] = useState(initialSheetState.requestedByPhone);
  const [approvedByName, setApprovedByName] = useState(initialSheetState.approvedByName);
  const [approvedByPhone, setApprovedByPhone] = useState(initialSheetState.approvedByPhone);
  const [receivedByName, setReceivedByName] = useState(initialSheetState.receivedByName);
  const [receivedByPhone, setReceivedByPhone] = useState(initialSheetState.receivedByPhone);
  const [inDateStr, setInDateStr] = useState(initialSheetState.inDateStr);
  const [inTimeStr, setInTimeStr] = useState(initialSheetState.inTimeStr);
  const [outDateStr, setOutDateStr] = useState(initialSheetState.outDateStr);
  const [outTimeStr, setOutTimeStr] = useState(initialSheetState.outTimeStr);
  const [remarks, setRemarks] = useState(initialSheetState.remarks);

  const [signatureModalVisible, setSignatureModalVisible] = useState(false);
  const [signatureTarget, setSignatureTarget] = useState<'driver' | 'receiver'>('receiver');
  const [driverSignature, setDriverSignature] = useState<string | null>(initialSheetState.driverSignature);
  const [receiverSignature, setReceiverSignature] = useState<string | null>(initialSheetState.receiverSignature);

  useEffect(() => {
    if (!visible) {
      return;
    }
    const nextState = buildWaybillStateFromOrder(order, driver);
    setSerialNo(nextState.serialNo);
    setWaybillDate(nextState.waybillDate);
    setOrigin(nextState.origin);
    setDestination(nextState.destination);
    setCustomer(nextState.customer);
    setDeliveryAddress(nextState.deliveryAddress);
    setVehicleName(nextState.vehicleName);
    setIdNumber(nextState.idNumber);
    setDriverName(nextState.driverName);
    setMobileNumber(nextState.mobileNumber);
    setTruckNo(nextState.truckNo);
    setCargoDesc(nextState.cargoDesc);
    setQuantity(nextState.quantity);
    setWeight(nextState.weight);
    setRequestedByName(nextState.requestedByName);
    setRequestedByPhone(nextState.requestedByPhone);
    setApprovedByName(nextState.approvedByName);
    setApprovedByPhone(nextState.approvedByPhone);
    setReceivedByName(nextState.receivedByName);
    setReceivedByPhone(nextState.receivedByPhone);
    setInDateStr(nextState.inDateStr);
    setInTimeStr(nextState.inTimeStr);
    setOutDateStr(nextState.outDateStr);
    setOutTimeStr(nextState.outTimeStr);
    setRemarks(nextState.remarks);
    setDriverSignature(nextState.driverSignature);
    setReceiverSignature(nextState.receiverSignature);
    setIsEditing(false);
  }, [visible, order, driver]);

  const handlePrintPdf = async () => {
    try {
      const baseUrl = api.getServerUrl();
      const orderIdentifier = order?.id || order?.trackingNumber || 'sample';
      const printUrl = `${baseUrl}/waybill/${orderIdentifier}?print=1`;

      if (Platform.OS === 'web') {
        window.open(printUrl, '_blank');
      } else {
        await WebBrowser.openBrowserAsync(printUrl);
      }
    } catch (err: any) {
      console.error(err);
      Alert.alert('Printing Error', err.message || 'Could not launch print view.');
    }
  };

  const handleShare = async () => {
    try {
      const baseUrl = api.getServerUrl();
      const orderIdentifier = order?.id || order?.trackingNumber || 'sample';
      const shareUrl = `${baseUrl}/waybill/${orderIdentifier}`;

      await Share.share({
        title: `Waybill ${serialNo}`,
        message: `MMT Logistics - Consignment Note (قسيمة بضاعة) #${serialNo}\nVehicle: ${truckNo}\nOrigin: ${origin}\nDestination: ${destination}\nCustomer: ${customer}\nView/Print Official Waybill: ${shareUrl}`,
        url: shareUrl,
      });
    } catch {
      // Ignore share cancellation
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        {/* Top Control Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <AppleSymbol iosName="xmark.circle.fill" fallbackName="close-circle" size={24} color="#71717a" />
          </TouchableOpacity>

          <View style={styles.topBarTitleGroup}>
            <Text style={styles.topBarTitle}>Waybill Generator</Text>
            <Text style={styles.topBarSubtitle}>قسيمة بضاعة رسمية</Text>
          </View>

          <View style={styles.topBarActionGroup}>
            <TouchableOpacity
              onPress={() => {
                setSignatureTarget('receiver');
                setSignatureModalVisible(true);
              }}
              style={styles.topBarSignBtn}
              activeOpacity={0.8}
            >
              <AppleSymbol iosName="pencil.tip.crop.circle" fallbackName="pencil" size={15} color="#FFFFFF" />
              <Text style={styles.topBarSignBtnText}>Sign</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setIsEditing(!isEditing)}
              style={[styles.actionBtn, isEditing && styles.actionBtnActive]}
            >
              <AppleSymbol
                iosName={isEditing ? 'checkmark' : 'pencil'}
                fallbackName={isEditing ? 'checkmark' : 'create-outline'}
                size={16}
                color={isEditing ? '#FFFFFF' : '#c49a2c'}
              />
              <Text style={[styles.actionBtnText, isEditing && styles.actionBtnTextActive]}>
                {isEditing ? 'Done' : 'Edit'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={handleShare} style={styles.iconActionBtn} accessibilityLabel="Share">
              <AppleSymbol iosName="square.and.arrow.up" fallbackName="share-outline" size={17} color="#0A84FF" />
            </TouchableOpacity>

            <TouchableOpacity onPress={handlePrintPdf} style={styles.printActionBtn}>
              <AppleSymbol iosName="printer.fill" fallbackName="print" size={16} color="#FFFFFF" />
              <Text style={styles.printActionBtnText}>Print PDF</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Scrollable Waybill Sheet */}
        <ScrollView
          style={styles.sheetScroll}
          contentContainerStyle={styles.sheetScrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* ── THE WAYBILL PAPER SHEET (EXACT 1:1 REPLICA) ── */}
          <View style={styles.paperSheet}>
            {/* ── HEADER ── */}
            <View style={styles.headerRow}>
              {/* Left Column: English Brand */}
              <View style={styles.headerLeftCol}>
                <Text style={styles.brandEnTitle1}>MAALAM AL MUDUN</Text>
                <Text style={styles.brandEnTitle2}>FOR TRANSPORTATION</Text>
                <Text style={styles.brandVatCr}>VAT: 31011949890003 - CR:NO.: 1013501667</Text>
              </View>

              {/* Center Column: MMT Logo */}
              <View style={styles.headerCenterCol}>
                <Image
                  source={require('@/assets/images/mmt-logo.png')}
                  style={styles.mmtLogo}
                  resizeMode="contain"
                />
              </View>

              {/* Right Column: Arabic Brand */}
              <View style={styles.headerRightCol}>
                <Text style={styles.brandArTitle1}>مؤسسة معالم المدن</Text>
                <Text style={styles.brandArTitle2}>لـلـنـقـلـيــــات</Text>
                <Text style={styles.brandVatCrAr}>الرقم الضريبي: ٣١٠١١٩٤٩٨٩٠٠٠٣ س.ت: ١٠١٣٥٠١٦٦٧</Text>
              </View>
            </View>

            {/* Pointed Divider with Chevron Notch */}
            <View style={styles.dividerWrapper}>
              <View style={styles.dividerLine} />
              <View style={styles.chevronTriangle} />
            </View>

            {/* ── TOP SECTION: SERIAL NO / BADGE / DATE ── */}
            <View style={styles.topBadgeRow}>
              {/* Serial No Box */}
              <View style={styles.serialBox}>
                {isEditing ? (
                  <TextInput
                    style={styles.inputBare}
                    value={serialNo}
                    onChangeText={setSerialNo}
                    placeholder="Waybill #"
                  />
                ) : (
                  <Text style={styles.serialText}>{serialNo}</Text>
                )}
              </View>

              {/* Center Badge: CONSIGNMENT NOTE */}
              <View style={styles.consignmentBadge}>
                <Text style={styles.consignmentBadgeAr}>قـسـمـة بـضـاعـه</Text>
                <Text style={styles.consignmentBadgeEn}>CONSIGNMENT NOTE</Text>
              </View>

              {/* Date Box */}
              <View style={styles.dateBox}>
                <Text style={styles.fieldLabelInline}>Date: </Text>
                {isEditing ? (
                  <TextInput
                    style={styles.inputBare}
                    value={waybillDate}
                    onChangeText={setWaybillDate}
                    placeholder="DD/MM/YYYY"
                  />
                ) : (
                  <Text style={styles.fieldValueInline}>{waybillDate}</Text>
                )}
              </View>
            </View>

            {/* ── ROUTE BOX (ORIGIN & DESTINATION) ── */}
            <View style={styles.routeBox}>
              <View style={styles.routeHalf}>
                <Text style={styles.fieldLabelInline}>* Origin: </Text>
                {isEditing ? (
                  <TextInput
                    style={styles.inputBare}
                    value={origin}
                    onChangeText={setOrigin}
                    placeholder="Origin"
                  />
                ) : (
                  <Text style={styles.fieldValueInline} numberOfLines={1}>{origin}</Text>
                )}
              </View>
              <View style={styles.routeDivider} />
              <View style={styles.routeHalf}>
                <Text style={styles.fieldLabelInline}>* Destination: </Text>
                {isEditing ? (
                  <TextInput
                    style={styles.inputBare}
                    value={destination}
                    onChangeText={setDestination}
                    placeholder="Destination"
                  />
                ) : (
                  <Text style={styles.fieldValueInline} numberOfLines={1}>{destination}</Text>
                )}
              </View>
            </View>

            {/* ── CUSTOMER BOX ── */}
            <View style={styles.fullBox}>
              <Text style={styles.fieldLabelInline}>Customer: </Text>
              {isEditing ? (
                <TextInput
                  style={styles.inputBare}
                  value={customer}
                  onChangeText={setCustomer}
                  placeholder="Customer Name"
                />
              ) : (
                <Text style={styles.fieldValueInline} numberOfLines={1}>{customer}</Text>
              )}
            </View>

            {/* ── DELIVERY ADDRESS BOX ── */}
            <View style={styles.fullBox}>
              <Text style={styles.fieldLabelInline}>Dellivery Address: </Text>
              {isEditing ? (
                <TextInput
                  style={styles.inputBare}
                  value={deliveryAddress}
                  onChangeText={setDeliveryAddress}
                  placeholder="Delivery Address"
                />
              ) : (
                <Text style={styles.fieldValueInline} numberOfLines={1}>{deliveryAddress}</Text>
              )}
            </View>

            {/* ── TRUCK DETAILS SECTION ── */}
            <View style={styles.truckDetailsSection}>
              {/* Mustard Banner */}
              <View style={styles.goldBanner}>
                <Text style={styles.goldBannerText}>TRUCK DETAILS</Text>
              </View>

              {/* 3 Rows of Paired Boxes */}
              <View style={styles.gridContainer}>
                {/* Row 1 */}
                <View style={styles.gridRow}>
                  <View style={styles.gridCell}>
                    <Text style={styles.fieldLabelInline}>Vehicle: </Text>
                    {isEditing ? (
                      <TextInput style={styles.inputBare} value={vehicleName} onChangeText={setVehicleName} />
                    ) : (
                      <Text style={styles.fieldValueInline} numberOfLines={1}>{vehicleName}</Text>
                    )}
                  </View>
                  <View style={styles.gridCell}>
                    <Text style={styles.fieldLabelInline}>ID Number: </Text>
                    {isEditing ? (
                      <TextInput style={styles.inputBare} value={idNumber} onChangeText={setIdNumber} />
                    ) : (
                      <Text style={styles.fieldValueInline} numberOfLines={1}>{idNumber}</Text>
                    )}
                  </View>
                </View>

                {/* Row 2 */}
                <View style={styles.gridRow}>
                  <View style={styles.gridCell}>
                    <Text style={styles.fieldLabelInline}>Driver Name: </Text>
                    {isEditing ? (
                      <TextInput style={styles.inputBare} value={driverName} onChangeText={setDriverName} />
                    ) : (
                      <Text style={styles.fieldValueInline} numberOfLines={1}>{driverName}</Text>
                    )}
                  </View>
                  <View style={styles.gridCell}>
                    <Text style={styles.fieldLabelInline}>Mobile Number: </Text>
                    {isEditing ? (
                      <TextInput style={styles.inputBare} value={mobileNumber} onChangeText={setMobileNumber} />
                    ) : (
                      <Text style={styles.fieldValueInline} numberOfLines={1}>{mobileNumber}</Text>
                    )}
                  </View>
                </View>

                {/* Row 3 */}
                <View style={styles.gridRow}>
                  <View style={styles.gridCell}>
                    <Text style={styles.fieldLabelInline}>Truck No: </Text>
                    {isEditing ? (
                      <TextInput style={styles.inputBare} value={truckNo} onChangeText={setTruckNo} />
                    ) : (
                      <Text style={styles.fieldValueInline} numberOfLines={1}>{truckNo}</Text>
                    )}
                  </View>
                  <View style={styles.gridCell}>
                    <Text style={styles.fieldLabelInline}>Sign. </Text>
                    {driverSignature ? (
                      <TouchableOpacity
                        onPress={() => {
                          setSignatureTarget('driver');
                          setSignatureModalVisible(true);
                        }}
                        style={styles.signaturePreviewBtn}
                        activeOpacity={0.7}
                      >
                        <SignatureImage signature={driverSignature} style={styles.signatureSmallImg} />
                        <Text style={styles.signatureEditTag}>Edit</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        onPress={() => {
                          setSignatureTarget('driver');
                          setSignatureModalVisible(true);
                        }}
                        style={styles.signaturePlaceholderBtn}
                        activeOpacity={0.7}
                      >
                        <AppleSymbol iosName="pencil.tip" fallbackName="pencil" size={11} color="#c49a2c" />
                        <Text style={styles.signaturePlaceholderText}>Add Sign</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </View>
            </View>

            {/* ── CARGO SECTION: DESCRIPTION | QUANTITY | WEIGHT ── */}
            <View style={styles.cargoSection}>
              {/* Header Banners */}
              <View style={styles.cargoHeaderRow}>
                <View style={[styles.goldBanner, styles.cargoDescBanner]}>
                  <Text style={styles.goldBannerText}>DESCRIPTION</Text>
                </View>
                <View style={[styles.goldBanner, styles.cargoQtyBanner]}>
                  <Text style={styles.goldBannerText}>QUANTITY</Text>
                </View>
                <View style={[styles.goldBanner, styles.cargoWeightBanner]}>
                  <Text style={styles.goldBannerText}>WEIGHT</Text>
                </View>
              </View>

              {/* Content Cells */}
              <View style={styles.cargoContentRow}>
                <View style={styles.cargoDescCell}>
                  {isEditing ? (
                    <TextInput
                      style={[styles.inputBare, { minHeight: 60 }]}
                      multiline
                      value={cargoDesc}
                      onChangeText={setCargoDesc}
                    />
                  ) : (
                    <Text style={styles.cargoDescText}>{cargoDesc}</Text>
                  )}
                  {order?.trackingNumber && (
                    <Text style={styles.cargoRefText}>Ref #{order.trackingNumber}</Text>
                  )}
                </View>

                <View style={styles.cargoQtyCell}>
                  {isEditing ? (
                    <TextInput style={styles.inputBareCentered} value={quantity} onChangeText={setQuantity} />
                  ) : (
                    <Text style={styles.cargoQtyText}>{quantity}</Text>
                  )}
                </View>

                <View style={styles.cargoWeightCell}>
                  {isEditing ? (
                    <TextInput style={styles.inputBareCentered} value={weight} onChangeText={setWeight} />
                  ) : (
                    <Text style={styles.cargoWeightText}>{weight}</Text>
                  )}
                </View>
              </View>

              {/* Condition Acknowledgment Clause */}
              <Text style={styles.clauseText}>
                We Have Received the above mentioned goods in good condition (To be filled by Receiver of Goods)
              </Text>
            </View>

            {/* ── BOTTOM HANDOVER & SIGNATURES SECTION ── */}
            <View style={styles.bottomSection}>
              {/* Left Column: 3 Stacked Signature Blocks with Vertical Gold Tabs */}
              <View style={styles.bottomLeftCol}>
                {/* 1. REQUESTED BY */}
                <View style={styles.sigCard}>
                  <View style={styles.verticalRibbon}>
                    <Text style={styles.verticalRibbonText}>REQ</Text>
                  </View>
                  <View style={styles.sigContent}>
                    <Text style={styles.sigLabel} numberOfLines={1}>Name: <Text style={styles.sigVal}>{requestedByName}</Text></Text>
                    <Text style={styles.sigLabel} numberOfLines={1}>ID/Mob: <Text style={styles.sigVal}>{requestedByPhone}</Text></Text>
                    <Text style={styles.sigLabel} numberOfLines={1}>Sign. <Text style={styles.sigMark}>✓ Approved</Text></Text>
                  </View>
                </View>

                {/* 2. APPROVED BY */}
                <View style={styles.sigCard}>
                  <View style={styles.verticalRibbon}>
                    <Text style={styles.verticalRibbonText}>APP</Text>
                  </View>
                  <View style={styles.sigContent}>
                    <Text style={styles.sigLabel} numberOfLines={1}>Name: <Text style={styles.sigVal}>{approvedByName}</Text></Text>
                    <Text style={styles.sigLabel} numberOfLines={1}>ID/Mob: <Text style={styles.sigVal}>{approvedByPhone}</Text></Text>
                    <Text style={styles.sigLabel} numberOfLines={1}>Sign. <Text style={styles.sigMark}>✓ Operations</Text></Text>
                  </View>
                </View>

                {/* 3. RECEIVED BY */}
                <View style={styles.sigCard}>
                  <View style={styles.verticalRibbon}>
                    <Text style={styles.verticalRibbonText}>REC</Text>
                  </View>
                  <View style={styles.sigContent}>
                    <Text style={styles.sigLabel} numberOfLines={1}>Name: <Text style={styles.sigVal}>{receivedByName}</Text></Text>
                    <Text style={styles.sigLabel} numberOfLines={1}>ID/Mob: <Text style={styles.sigVal}>{receivedByPhone}</Text></Text>
                    <View style={styles.sigSignRow}>
                      <Text style={styles.sigLabel}>Sign. </Text>
                      {receiverSignature ? (
                        <TouchableOpacity
                          onPress={() => {
                            setSignatureTarget('receiver');
                            setSignatureModalVisible(true);
                          }}
                          style={styles.signaturePreviewBtn}
                          activeOpacity={0.7}
                        >
                          <SignatureImage signature={receiverSignature} style={styles.signatureSmallImg} />
                          <Text style={styles.signatureEditTag}>Change</Text>
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          onPress={() => {
                            setSignatureTarget('receiver');
                            setSignatureModalVisible(true);
                          }}
                          style={styles.signaturePlaceholderBtn}
                          activeOpacity={0.7}
                        >
                          <AppleSymbol iosName="pencil.and.outline" fallbackName="pencil" size={11} color="#c49a2c" />
                          <Text style={styles.signaturePlaceholderText}>Add Sign</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </View>
              </View>

              {/* Right Column: Timings & Remarks / Stamp */}
              <View style={styles.bottomRightCol}>
                {/* IN / OUT Timings Card */}
                <View style={styles.timingCard}>
                  {/* IN */}
                  <View style={styles.timingRow}>
                    <View style={styles.inBadge}>
                      <Text style={styles.inBadgeText}>IN ⬅</Text>
                    </View>
                    <Text style={styles.timingText} numberOfLines={1}>Date: {inDateStr}</Text>
                    <View style={styles.timingSeparator} />
                    <Text style={styles.timingText} numberOfLines={1}>Time: {inTimeStr}</Text>
                  </View>

                  <View style={styles.timingDivider} />

                  {/* OUT */}
                  <View style={styles.timingRow}>
                    <View style={styles.outBadge}>
                      <Text style={styles.outBadgeText}>OUT ➡</Text>
                    </View>
                    <Text style={styles.timingText} numberOfLines={1}>Date: {outDateStr}</Text>
                    <View style={styles.timingSeparator} />
                    <Text style={styles.timingText} numberOfLines={1}>Time: {outTimeStr}</Text>
                  </View>
                </View>

                {/* Stamp & Remarks Box */}
                <View style={styles.stampBox}>
                  {/* Circular Seal graphic */}
                  <View style={styles.stampCircle}>
                    <Text style={styles.stampCircleBrand}>MAALAM AL MUDUN</Text>
                    <Text style={styles.stampCircleTitle}>MMT LOGISTICS</Text>
                    <Text style={styles.stampCircleCr}>CR: 1013501667</Text>
                    <Text style={styles.stampCircleApproved}>★ APPROVED ★</Text>
                  </View>
                  <Text style={styles.stampWatermark}>Remarks and Company Stamp</Text>
                </View>
              </View>
            </View>

            {/* ── FOOTER CONTACT & ADDRESS ── */}
            <View style={styles.footerBox}>
              <View style={styles.footerLeft}>
                <Text style={styles.footerPhoneEn}>(+966) 50 619 0760, 56 170 9857, 50 766 3326</Text>
                <Text style={styles.footerPhoneAr}>(+٩٦٦) ٥٠ ٦١٩ ٠٧٦٠ - ٥٦ ١٧٠ ٩٨٥٧ - ٥٠ ٧٦٦ ٣٣٢٦</Text>
              </View>
              <View style={styles.footerRight}>
                <Text style={styles.footerAddressAr}>
                  شارع هارون الرشيد - السلي - الرياض - المملكة العربية السعودية - الفروع: الدمام - جدة
                </Text>
                <Text style={styles.footerAddressEn}>
                  Haroon Al Rasheed St. - Suly - Riyadh - KSA - Branches: Dammam - Jeddah
                </Text>
                <View style={styles.footerLinksRow}>
                  <Text style={styles.footerLinkText}>✉ info@maalamalmudun.com</Text>
                  <Text style={styles.footerLinkTextGold}>🌐 www.maalamalmudun.com</Text>
                </View>
              </View>
            </View>
          </View>

          <View style={{ height: 70 }} />
        </ScrollView>

        {/* Floating Bottom Quick Sign / Print Bar */}
        <View style={styles.floatingBottomBar}>
          <TouchableOpacity
            style={styles.floatingSignBtn}
            onPress={() => {
              setSignatureTarget('receiver');
              setSignatureModalVisible(true);
            }}
            activeOpacity={0.8}
          >
            <AppleSymbol iosName="pencil.tip.crop.circle.badge.plus" fallbackName="pencil" size={17} color="#FFFFFF" />
            <Text style={styles.floatingSignBtnText}>
              {receiverSignature ? 'Change Signature (تعديل التوقيع)' : '✍ Add Signature (توقيع باليد)'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.floatingPrintBtn}
            onPress={handlePrintPdf}
            activeOpacity={0.8}
          >
            <AppleSymbol iosName="printer.fill" fallbackName="print" size={15} color="#FFFFFF" />
            <Text style={styles.floatingPrintBtnText}>Print</Text>
          </TouchableOpacity>
        </View>

        {/* ── HANDWRITTEN SIGNATURE DRAWING PAD MODAL ── */}
        <SignaturePadModal
          visible={signatureModalVisible}
          onClose={() => setSignatureModalVisible(false)}
          onSave={async (sigDataUrl) => {
            const targetRole = signatureTarget;
            if (targetRole === 'driver') {
              setDriverSignature(sigDataUrl);
            } else {
              setReceiverSignature(sigDataUrl);
            }

            if (!order?.id) {
              return;
            }

            const attachmentPayload = JSON.stringify(
              targetRole === 'driver'
                ? {
                    type: 'WAYBILL_SIGNATURE',
                    driverSignatureUri: sigDataUrl,
                    timestamp: new Date().toISOString(),
                  }
                : {
                    type: 'WAYBILL_SIGNATURE',
                    signatureUri: sigDataUrl,
                    receiverName: receivedByName.trim() || undefined,
                    timestamp: new Date().toISOString(),
                  }
            );

            try {
              await api.updateJobStatus(order.id, {
                attachmentReferences: attachmentPayload,
                ...(targetRole === 'driver'
                  ? { driverSignature: sigDataUrl }
                  : { receiverSignature: sigDataUrl }),
              });
              onSignatureSaved?.(order.id, targetRole, sigDataUrl);
            } catch (error: unknown) {
              const message = error instanceof Error ? error.message : 'Could not save signature to server.';
              Alert.alert('Signature Save Failed', message);
            }
          }}
          title={signatureTarget === 'driver' ? 'Driver Signature · توقيع السائق' : 'Receiver Signature · توقيع المستلم'}
          subtitle={
            signatureTarget === 'driver'
              ? 'Sign below to certify vehicle inspection & dispatch'
              : 'Sign below to confirm goods received in good condition'
          }
          signerName={signatureTarget === 'driver' ? driverName : receivedByName}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#09090b',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#27272a',
    backgroundColor: '#18181b',
  },
  closeBtn: {
    padding: 4,
  },
  topBarTitleGroup: {
    flex: 1,
    marginLeft: 12,
  },
  topBarTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#f4f4f5',
  },
  topBarSubtitle: {
    fontSize: 11,
    color: '#c49a2c',
    fontWeight: '600',
  },
  topBarActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#c49a2c',
    backgroundColor: 'transparent',
  },
  actionBtnActive: {
    backgroundColor: '#c49a2c',
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#c49a2c',
  },
  actionBtnTextActive: {
    color: '#FFFFFF',
  },
  iconActionBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#27272a',
  },
  printActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#c49a2c',
  },
  printActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sheetScroll: {
    flex: 1,
    backgroundColor: '#18181b',
  },
  sheetScrollContent: {
    paddingHorizontal: 10,
    paddingVertical: 16,
    alignItems: 'center',
  },
  paperSheet: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#9ca3af',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeftCol: {
    width: '38%',
  },
  brandEnTitle1: {
    fontSize: 11,
    fontWeight: '900',
    color: '#4b5563',
    lineHeight: 12,
  },
  brandEnTitle2: {
    fontSize: 9,
    fontWeight: '900',
    color: '#4b5563',
    lineHeight: 11,
    marginBottom: 2,
  },
  brandVatCr: {
    fontSize: 6.5,
    fontWeight: '700',
    color: '#6b7280',
    lineHeight: 8,
  },
  headerCenterCol: {
    width: '24%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mmtLogo: {
    width: 46,
    height: 46,
  },
  headerRightCol: {
    width: '38%',
    alignItems: 'flex-end',
  },
  brandArTitle1: {
    fontSize: 12,
    fontWeight: '900',
    color: '#4b5563',
    lineHeight: 13,
  },
  brandArTitle2: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#4b5563',
    lineHeight: 12,
    marginBottom: 2,
  },
  brandVatCrAr: {
    fontSize: 6.5,
    fontWeight: '700',
    color: '#6b7280',
    lineHeight: 8,
    textAlign: 'right',
  },
  dividerWrapper: {
    marginTop: 6,
    position: 'relative',
    alignItems: 'center',
  },
  dividerLine: {
    width: '100%',
    height: 1.5,
    backgroundColor: '#9ca3af',
  },
  chevronTriangle: {
    width: 0,
    height: 0,
    backgroundColor: 'transparent',
    borderStyle: 'solid',
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderTopWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#9ca3af',
    position: 'absolute',
    top: 1,
  },
  topBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    gap: 6,
  },
  serialBox: {
    flex: 1,
    height: 32,
    borderWidth: 1.2,
    borderColor: '#9ca3af',
    borderRadius: 6,
    paddingHorizontal: 8,
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  serialText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1f2937',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  consignmentBadge: {
    flex: 1.4,
    height: 36,
    backgroundColor: '#3e4752',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  consignmentBadgeAr: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 13,
  },
  consignmentBadgeEn: {
    fontSize: 8.5,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.8,
    lineHeight: 10,
  },
  dateBox: {
    flex: 1,
    height: 32,
    borderWidth: 1.2,
    borderColor: '#9ca3af',
    borderRadius: 6,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  routeBox: {
    flexDirection: 'row',
    borderWidth: 1.2,
    borderColor: '#9ca3af',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginTop: 6,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  routeHalf: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  routeDivider: {
    width: 1,
    height: 14,
    backgroundColor: '#d1d5db',
    marginHorizontal: 6,
  },
  fullBox: {
    borderWidth: 1.2,
    borderColor: '#9ca3af',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginTop: 5,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  truckDetailsSection: {
    marginTop: 6,
  },
  goldBanner: {
    backgroundColor: '#c49a2c',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  goldBannerText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  gridContainer: {
    marginTop: 4,
    gap: 4,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 4,
  },
  gridCell: {
    flex: 1,
    borderWidth: 1.2,
    borderColor: '#9ca3af',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    minHeight: 28,
  },
  fieldLabelInline: {
    fontSize: 9,
    fontWeight: '700',
    color: '#4b5563',
  },
  fieldValueInline: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#1f2937',
    flex: 1,
  },
  signatureSample: {
    fontSize: 10,
    fontStyle: 'italic',
    fontWeight: '700',
    color: '#374151',
  },
  cargoSection: {
    marginTop: 6,
  },
  cargoHeaderRow: {
    flexDirection: 'row',
    gap: 4,
  },
  cargoDescBanner: {
    flex: 3,
  },
  cargoQtyBanner: {
    flex: 1,
    alignItems: 'center',
  },
  cargoWeightBanner: {
    flex: 1,
    alignItems: 'center',
  },
  cargoContentRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 4,
  },
  cargoDescCell: {
    flex: 3,
    borderWidth: 1.2,
    borderColor: '#9ca3af',
    borderRadius: 6,
    padding: 6,
    minHeight: 65,
    backgroundColor: '#FFFFFF',
    justifyContent: 'space-between',
  },
  cargoDescText: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#1f2937',
    lineHeight: 13,
  },
  cargoRefText: {
    fontSize: 8,
    color: '#6b7280',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginTop: 4,
  },
  cargoQtyCell: {
    flex: 1,
    borderWidth: 1.2,
    borderColor: '#9ca3af',
    borderRadius: 6,
    padding: 4,
    minHeight: 65,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cargoQtyText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#1f2937',
    textAlign: 'center',
  },
  cargoWeightCell: {
    flex: 1,
    borderWidth: 1.2,
    borderColor: '#9ca3af',
    borderRadius: 6,
    padding: 4,
    minHeight: 65,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cargoWeightText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#1f2937',
    textAlign: 'center',
  },
  clauseText: {
    fontSize: 8,
    fontStyle: 'italic',
    color: '#4b5563',
    marginTop: 4,
    fontWeight: '600',
  },
  bottomSection: {
    flexDirection: 'row',
    marginTop: 6,
    gap: 5,
  },
  bottomLeftCol: {
    flex: 1.1,
    gap: 4,
  },
  sigCard: {
    borderWidth: 1.2,
    borderColor: '#9ca3af',
    borderRadius: 6,
    flexDirection: 'row',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    height: 48,
  },
  verticalRibbon: {
    width: 20,
    backgroundColor: '#c49a2c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  verticalRibbonText: {
    color: '#FFFFFF',
    fontSize: 7.5,
    fontWeight: '900',
  },
  sigContent: {
    flex: 1,
    paddingHorizontal: 6,
    paddingVertical: 3,
    justifyContent: 'space-between',
  },
  sigLabel: {
    fontSize: 8,
    fontWeight: '700',
    color: '#4b5563',
  },
  sigVal: {
    fontWeight: '700',
    color: '#1f2937',
  },
  sigMark: {
    fontStyle: 'italic',
    fontWeight: '700',
    color: '#4b5563',
  },
  sigMarkGreen: {
    fontStyle: 'italic',
    fontWeight: '800',
    color: '#059669',
  },
  bottomRightCol: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 4,
  },
  timingCard: {
    borderWidth: 1.2,
    borderColor: '#9ca3af',
    borderRadius: 6,
    padding: 4,
    backgroundColor: '#FFFFFF',
    justifyContent: 'space-between',
    height: 60,
  },
  timingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inBadge: {
    backgroundColor: '#c49a2c',
    borderRadius: 10,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  inBadgeText: {
    fontSize: 7.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  outBadge: {
    backgroundColor: '#4b5563',
    borderRadius: 10,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  outBadgeText: {
    fontSize: 7.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  timingText: {
    fontSize: 7.5,
    fontWeight: '700',
    color: '#374151',
  },
  timingSeparator: {
    width: 1,
    height: 10,
    backgroundColor: '#d1d5db',
  },
  timingDivider: {
    width: '100%',
    height: 1,
    backgroundColor: '#e5e7eb',
  },
  stampBox: {
    flex: 1,
    borderWidth: 1.2,
    borderColor: '#9ca3af',
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    minHeight: 78,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    padding: 4,
  },
  stampCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: 'rgba(196, 154, 44, 0.45)',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-8deg' }],
  },
  stampCircleBrand: {
    fontSize: 5,
    fontWeight: '900',
    color: '#c49a2c',
  },
  stampCircleTitle: {
    fontSize: 6.5,
    fontWeight: '900',
    color: '#c49a2c',
    marginVertical: 1,
  },
  stampCircleCr: {
    fontSize: 4.5,
    fontWeight: '700',
    color: '#c49a2c',
  },
  stampCircleApproved: {
    fontSize: 5.5,
    fontWeight: '900',
    color: '#c49a2c',
    marginTop: 1,
  },
  stampWatermark: {
    position: 'absolute',
    bottom: 2,
    fontSize: 7.5,
    fontStyle: 'italic',
    color: '#9ca3af',
    textAlign: 'center',
  },
  footerBox: {
    marginTop: 6,
    borderWidth: 1.2,
    borderColor: '#9ca3af',
    borderRadius: 6,
    padding: 6,
    backgroundColor: '#FFFFFF',
  },
  footerLeft: {
    marginBottom: 3,
  },
  footerPhoneEn: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#1f2937',
  },
  footerPhoneAr: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#4b5563',
  },
  footerRight: {
    alignItems: 'flex-end',
  },
  footerAddressAr: {
    fontSize: 7.5,
    fontWeight: '800',
    color: '#1f2937',
    textAlign: 'right',
  },
  footerAddressEn: {
    fontSize: 7,
    fontWeight: '600',
    color: '#4b5563',
    textAlign: 'right',
    marginTop: 1,
  },
  footerLinksRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  footerLinkText: {
    fontSize: 7,
    color: '#374151',
  },
  footerLinkTextGold: {
    fontSize: 7,
    fontWeight: '700',
    color: '#c49a2c',
  },
  inputBare: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#0A84FF',
    flex: 1,
    padding: 0,
    margin: 0,
  },
  inputBareCentered: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#0A84FF',
    textAlign: 'center',
    padding: 0,
    margin: 0,
  },
  signaturePreviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 4,
  },
  signatureSmallImg: {
    width: 80,
    height: 26,
    backgroundColor: 'transparent',
  },
  signatureEditTag: {
    fontSize: 9,
    color: '#0A84FF',
    fontWeight: '600',
  },
  signaturePlaceholderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(196, 154, 44, 0.1)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(196, 154, 44, 0.35)',
    marginLeft: 4,
  },
  signaturePlaceholderText: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#c49a2c',
  },
  sigSignRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  topBarSignBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#c49a2c',
  },
  topBarSignBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  floatingBottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#18181b',
    borderTopWidth: 1,
    borderTopColor: '#27272a',
  },
  floatingSignBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#c49a2c',
    paddingVertical: 12,
    borderRadius: 10,
  },
  floatingSignBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  floatingPrintBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#27272a',
    borderWidth: 1,
    borderColor: '#3f3f46',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 10,
  },
  floatingPrintBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
