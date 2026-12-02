'use client';

import React from 'react';
import { ArrowLeft, ArrowRight, Globe, Mail } from 'lucide-react';
import {
  WaybillData,
  OrderLocationLike,
  OrderLike,
  formatWaybillDataFromOrder,
  SAMPLE_WAYBILL_DATA,
  extractSignatureSrc,
} from '@/lib/waybill';

export type { WaybillData, OrderLocationLike, OrderLike };
export { formatWaybillDataFromOrder, SAMPLE_WAYBILL_DATA, extractSignatureSrc };

interface WaybillDocumentProps {
  data: WaybillData;
  className?: string;
  hidePrintControls?: boolean;
  autoPrint?: boolean;
  onPrint?: () => void;
}

export default function WaybillDocument({
  data,
  className = '',
  hidePrintControls = false,
  autoPrint = false,
  onPrint,
}: WaybillDocumentProps) {
  React.useEffect(() => {
    if (autoPrint && typeof window !== 'undefined') {
      const timer = setTimeout(() => {
        window.print();
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [autoPrint]);

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
    } else if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const driverSigSrc = extractSignatureSrc(data.driverSignature);
  const receiverSigSrc = extractSignatureSrc(data.receiverSignature);

  return (
    <div className={`waybill-wrapper flex flex-col items-center ${className}`}>
      {/* Print Controls Bar */}
      {!hidePrintControls && (
        <div className="no-print w-full max-w-[820px] mb-4 flex items-center justify-between p-3 rounded-xl bg-neutral-900 border border-neutral-800 text-white shadow-lg">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse" />
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-300">
              Official Consignment Note (قسيمة بضاعة)
            </span>
            <span className="text-neutral-600">•</span>
            <span className="text-xs font-mono text-amber-400">{data.waybillNumber || data.trackingNumber}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-4 py-2 rounded-lg bg-[#c49a2c] hover:bg-[#b58b22] text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              Print / Save PDF (A4)
            </button>
          </div>
        </div>
      )}

      {/* ── THE PRINTABLE WAYBILL SHEET (EXACT 1:1 REPLICA) ── */}
      <div
        id="waybill-sheet"
        className="waybill-sheet bg-white text-neutral-900 w-full max-w-[820px] p-6 sm:p-8 rounded-lg shadow-xl border border-neutral-300 print:border-none print:shadow-none print:p-0 print:max-w-none print:w-full"
        style={{
          fontFamily: 'Arial, "Helvetica Neue", Helvetica, "Segoe UI", sans-serif',
          color: '#222222',
        }}
      >
        {/* ── HEADER SECTION ── */}
        <div className="relative pb-3">
          <div className="flex items-center justify-between gap-2">
            {/* Left Column: English Brand */}
            <div className="w-[38%] text-left">
              <h1 className="text-[17px] sm:text-[19px] font-black uppercase tracking-tight text-[#4b5563] leading-none mb-1">
                MAALAM AL MUDUN
              </h1>
              <h2 className="text-[14px] sm:text-[15px] font-black uppercase tracking-tight text-[#4b5563] leading-none mb-1.5">
                FOR TRANSPORTATION
              </h2>
              <p className="text-[10px] sm:text-[11px] font-bold text-[#6b7280] leading-tight">
                VAT: 31011949890003 - CR:NO.: 1013501667
              </p>
            </div>

            {/* Center Column: MMT Logo */}
            <div className="w-[24%] flex flex-col items-center justify-center">
              <div className="w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center p-0.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/mmt-logo.png"
                  alt="MMT Logo"
                  className="w-full h-full object-contain"
                />
              </div>
            </div>

            {/* Right Column: Arabic Brand */}
            <div className="w-[38%] text-right" dir="rtl">
              <h1 className="text-[18px] sm:text-[20px] font-black text-[#4b5563] leading-none mb-1">
                مؤسسة معالم المدن
              </h1>
              <h2 className="text-[16px] sm:text-[18px] font-black text-[#4b5563] leading-none mb-1.5">
                لـلـنـقـلـيــــات
              </h2>
              <p className="text-[10px] sm:text-[11px] font-bold text-[#6b7280] leading-tight font-mono">
                الرقم الضريبي: ٣١٠١١٩٤٩٨٩٠٠٠٣ س.ت: ١٠١٣٥٠١٦٦٧
              </p>
            </div>
          </div>

          {/* Pointed Divider Line with Chevron */}
          <div className="relative mt-2">
            <div className="w-full h-[2px] bg-[#9ca3af]" />
            <div className="absolute left-1/2 -top-[1px] -translate-x-1/2 w-0 h-0 border-l-[14px] border-l-transparent border-r-[14px] border-r-transparent border-t-[10px] border-t-[#9ca3af]" />
          </div>
        </div>

        {/* ── TOP SECTION: SERIAL NO / BADGE / DATE ── */}
        <div className="mt-3 flex items-center justify-between gap-3">
          {/* Serial / Waybill No Box */}
          <div className="w-[30%] h-10 border-[1.5px] border-[#9ca3af] rounded-lg px-3 flex items-center justify-start bg-white">
            <span className="text-xs font-bold text-[#374151] font-mono">
              {data.waybillNumber || data.trackingNumber || ''}
            </span>
          </div>

          {/* Center Badge: CONSIGNMENT NOTE */}
          <div className="w-[40%] h-12 bg-[#3e4752] text-white rounded-xl px-4 flex flex-col items-center justify-center shadow-xs">
            <span className="text-[14px] sm:text-[15px] font-bold leading-tight" dir="rtl">
              قـسـمـة بـضـاعـه
            </span>
            <span className="text-[10px] sm:text-[11px] font-black tracking-widest leading-none uppercase">
              CONSIGNMENT NOTE
            </span>
          </div>

          {/* Date Box */}
          <div className="w-[30%] h-10 border-[1.5px] border-[#9ca3af] rounded-lg px-3 flex items-center justify-start bg-white text-xs text-[#374151]">
            <span className="font-bold mr-1">Date:</span>
            <span className="font-mono font-semibold">{data.date || '    /    /    '}</span>
          </div>
        </div>

        {/* ── ROUTE BOX (ORIGIN & DESTINATION) ── */}
        <div className="mt-2.5 border-[1.5px] border-[#9ca3af] rounded-lg px-3 py-2 bg-white flex items-center justify-between text-xs text-[#1f2937]">
          <div className="flex-1 flex items-center gap-1.5 min-w-0 pr-2">
            <span className="font-bold text-[#4b5563] shrink-0">* Origin:</span>
            <span className="font-semibold truncate">{data.origin || ''}</span>
          </div>
          <div className="flex-1 flex items-center gap-1.5 min-w-0 pl-2 border-l border-neutral-300">
            <span className="font-bold text-[#4b5563] shrink-0">* Destination:</span>
            <span className="font-semibold truncate">{data.destination || ''}</span>
          </div>
        </div>

        {/* ── CUSTOMER BOX ── */}
        <div className="mt-2.5 border-[1.5px] border-[#9ca3af] rounded-lg px-3 py-2 bg-white text-xs text-[#1f2937] flex items-center gap-1.5">
          <span className="font-bold text-[#4b5563] shrink-0">Customer:</span>
          <span className="font-semibold truncate">{data.customer || ''}</span>
        </div>

        {/* ── DELIVERY ADDRESS BOX ── */}
        <div className="mt-2.5 border-[1.5px] border-[#9ca3af] rounded-lg px-3 py-2 bg-white text-xs text-[#1f2937] flex items-center gap-1.5">
          <span className="font-bold text-[#4b5563] shrink-0">Dellivery Address:</span>
          <span className="font-semibold truncate">{data.deliveryAddress || ''}</span>
        </div>

        {/* ── TRUCK DETAILS SECTION ── */}
        <div className="mt-3">
          {/* Golden Banner */}
          <div className="bg-[#c49a2c] text-white font-black text-xs uppercase px-3 py-1.5 rounded-t-lg tracking-wider">
            TRUCK DETAILS
          </div>

          {/* 3 Rows of 2-Column Rounded Inputs */}
          <div className="space-y-1.5 mt-1.5">
            {/* Row 1 */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="border-[1.5px] border-[#9ca3af] rounded-lg px-3 py-1.5 flex items-center gap-1.5 bg-white">
                <span className="font-bold text-[#4b5563] shrink-0">Vehicle:</span>
                <span className="font-semibold truncate">{data.vehicle || ''}</span>
              </div>
              <div className="border-[1.5px] border-[#9ca3af] rounded-lg px-3 py-1.5 flex items-center gap-1.5 bg-white">
                <span className="font-bold text-[#4b5563] shrink-0">ID Number:</span>
                <span className="font-semibold font-mono truncate">{data.driverIdNumber || ''}</span>
              </div>
            </div>

            {/* Row 2 */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="border-[1.5px] border-[#9ca3af] rounded-lg px-3 py-1.5 flex items-center gap-1.5 bg-white">
                <span className="font-bold text-[#4b5563] shrink-0">Driver Name:</span>
                <span className="font-semibold truncate">{data.driverName || ''}</span>
              </div>
              <div className="border-[1.5px] border-[#9ca3af] rounded-lg px-3 py-1.5 flex items-center gap-1.5 bg-white">
                <span className="font-bold text-[#4b5563] shrink-0">Mobile Number:</span>
                <span className="font-semibold font-mono truncate">{data.driverPhone || ''}</span>
              </div>
            </div>

            {/* Row 3 */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="border-[1.5px] border-[#9ca3af] rounded-lg px-3 py-1.5 flex items-center gap-1.5 bg-white">
                <span className="font-bold text-[#4b5563] shrink-0">Truck No:</span>
                <span className="font-semibold truncate">{data.truckNo || ''}</span>
              </div>
              <div className="border-[1.5px] border-[#9ca3af] rounded-lg px-3 py-1.5 flex items-center gap-1.5 bg-white min-h-[34px]">
                <span className="font-bold text-[#4b5563] shrink-0">Sign.</span>
                {driverSigSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={driverSigSrc}
                    alt="Driver Signature"
                    className="max-h-7 max-w-[130px] object-contain ml-2"
                  />
                ) : (
                  <span className="font-serif italic font-bold text-neutral-700 ml-2">
                    {data.driverName ? `✓ ${data.driverName.split(' ')[0]}` : ''}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── CARGO TABLE: DESCRIPTION | QUANTITY | WEIGHT ── */}
        <div className="mt-3">
          {/* Header Banners */}
          <div className="grid grid-cols-12 gap-2 text-white font-black text-xs uppercase tracking-wider text-center">
            <div className="col-span-8 bg-[#c49a2c] py-1.5 rounded-lg text-left px-3">
              DESCRIPTION
            </div>
            <div className="col-span-2 bg-[#c49a2c] py-1.5 rounded-lg">
              QUANTITY
            </div>
            <div className="col-span-2 bg-[#c49a2c] py-1.5 rounded-lg">
              WEIGHT
            </div>
          </div>

          {/* Content Columns (Tall Rounded Boxes) */}
          <div className="grid grid-cols-12 gap-2 mt-1.5 text-xs text-[#1f2937]">
            {/* Description Box */}
            <div className="col-span-8 border-[1.5px] border-[#9ca3af] rounded-lg p-3 min-h-[90px] bg-white flex flex-col justify-between">
              <p className="font-medium whitespace-pre-wrap leading-relaxed">
                {data.cargoDescription || ''}
              </p>
              {data.trackingNumber && (
                <div className="text-[10px] text-neutral-500 font-mono mt-2">
                  Ref Tracking: #{data.trackingNumber}
                </div>
              )}
            </div>

            {/* Quantity Box */}
            <div className="col-span-2 border-[1.5px] border-[#9ca3af] rounded-lg p-2 min-h-[90px] bg-white flex items-center justify-center text-center font-bold font-mono">
              {data.quantity || ''}
            </div>

            {/* Weight Box */}
            <div className="col-span-2 border-[1.5px] border-[#9ca3af] rounded-lg p-2 min-h-[90px] bg-white flex items-center justify-center text-center font-bold font-mono">
              {data.weight || ''}
            </div>
          </div>

          {/* Condition Acknowledgment Clause */}
          <p className="text-[10px] sm:text-[11px] italic text-[#4b5563] mt-2 font-medium">
            We Have Received the above mentioned goods in good condition (To be filled by Receiver of Goods)
          </p>
        </div>

        {/* ── BOTTOM HANDOVER & SIGNATURES SECTION ── */}
        <div className="mt-2.5 grid grid-cols-12 gap-2.5">
          {/* Left Column (52%): 3 Stacked Signature Blocks with Vertical Mustard Tabs */}
          <div className="col-span-6 sm:col-span-6 space-y-2">
            {/* REQUESTED BY */}
            <div className="border-[1.5px] border-[#9ca3af] rounded-lg overflow-hidden flex bg-white h-[68px]">
              <div className="bg-[#c49a2c] text-white font-black text-[9px] uppercase px-1.5 py-1 flex items-center justify-center shrink-0 [writing-mode:vertical-lr] rotate-180 tracking-wider">
                REQUESTED BY
              </div>
              <div className="p-2 flex-1 flex flex-col justify-between text-[11px]">
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#4b5563]">Name:</span>
                  <span className="font-semibold truncate">{data.requestedBy || 'Dispatch Operations'}</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#4b5563]">ID/Mob.No.:</span>
                  <span className="font-mono">{data.requestedByPhone || '+966 11 200 4400'}</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#4b5563]">Sign.</span>
                  <span className="font-serif italic text-neutral-600 font-bold ml-2">✓ Certified</span>
                </div>
              </div>
            </div>

            {/* APPROVED BY */}
            <div className="border-[1.5px] border-[#9ca3af] rounded-lg overflow-hidden flex bg-white h-[68px]">
              <div className="bg-[#c49a2c] text-white font-black text-[9px] uppercase px-1.5 py-1 flex items-center justify-center shrink-0 [writing-mode:vertical-lr] rotate-180 tracking-wider">
                APPROVED BY
              </div>
              <div className="p-2 flex-1 flex flex-col justify-between text-[11px]">
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#4b5563]">Name:</span>
                  <span className="font-semibold truncate">{data.approvedBy || 'Fleet Manager'}</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#4b5563]">ID/Mob.No.:</span>
                  <span className="font-mono">{data.approvedByPhone || '+966 50 619 0760'}</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#4b5563]">Sign.</span>
                  <span className="font-serif italic text-neutral-600 font-bold ml-2">✓ Approved</span>
                </div>
              </div>
            </div>

            {/* RECEIVED BY */}
            <div className="border-[1.5px] border-[#9ca3af] rounded-lg overflow-hidden flex bg-white h-[68px]">
              <div className="bg-[#c49a2c] text-white font-black text-[9px] uppercase px-1.5 py-1 flex items-center justify-center shrink-0 [writing-mode:vertical-lr] rotate-180 tracking-wider">
                RECEIVED BY
              </div>
              <div className="p-2 flex-1 flex flex-col justify-between text-[11px]">
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#4b5563]">Name:</span>
                  <span className="font-semibold truncate">{data.receivedBy || ''}</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#4b5563]">ID/Mob.No.:</span>
                  <span className="font-mono">{data.receivedByPhone || ''}</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#4b5563]">Sign.</span>
                  {receiverSigSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={receiverSigSrc}
                      alt="Receiver Signature"
                      className="max-h-6 max-w-[140px] object-contain ml-2"
                    />
                  ) : (
                    <span className="font-serif italic font-bold text-emerald-700 ml-2">
                      {data.isDelivered ? '✓ Received in Good Condition' : ''}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (48%): Timing Blocks + Company Stamp Box */}
          <div className="col-span-6 sm:col-span-6 flex flex-col justify-between space-y-2">
            {/* Top Timing Box */}
            <div className="border-[1.5px] border-[#9ca3af] rounded-lg p-2 bg-white flex flex-col justify-around h-[90px] text-xs">
              {/* IN Row */}
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1">
                  <span className="w-5 h-5 rounded-full bg-[#c49a2c] text-white flex items-center justify-center font-bold text-[9px]">
                    IN
                  </span>
                  <ArrowLeft className="w-3.5 h-3.5 text-[#c49a2c]" />
                </div>
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#4b5563]">Date:</span>
                  <span className="font-mono font-medium">{data.inDate || '    /    /    '}</span>
                </div>
                <div className="h-4 w-[1px] bg-neutral-300" />
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#4b5563]">Time:</span>
                  <span className="font-mono font-medium">{data.inTime || '       '}</span>
                </div>
              </div>

              <div className="w-full h-[1px] bg-neutral-200" />

              {/* OUT Row */}
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1">
                  <span className="w-5 h-5 rounded-full bg-[#4b5563] text-white flex items-center justify-center font-bold text-[9px]">
                    OUT
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#4b5563]" />
                </div>
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#4b5563]">Date:</span>
                  <span className="font-mono font-medium">{data.outDate || '    /    /    '}</span>
                </div>
                <div className="h-4 w-[1px] bg-neutral-300" />
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#4b5563]">Time:</span>
                  <span className="font-mono font-medium">{data.outTime || '       '}</span>
                </div>
              </div>
            </div>

            {/* Remarks and Company Stamp Box */}
            <div className="border-[1.5px] border-[#9ca3af] rounded-lg p-3 bg-white flex-1 min-h-[118px] relative flex flex-col items-center justify-center text-center">
              {/* Stamp Graphic representation */}
              <div className="w-24 h-24 rounded-full border-2 border-dashed border-[#c49a2c]/50 flex flex-col items-center justify-center text-[#c49a2c] p-1 rotate-[-8deg] opacity-75 pointer-events-none select-none">
                <span className="text-[7px] font-black uppercase tracking-tighter">MAALAM AL MUDUN</span>
                <span className="text-[9px] font-black my-0.5">MMT LOGISTICS</span>
                <span className="text-[6px] font-bold">CR: 1013501667</span>
                <span className="text-[8px] font-black mt-0.5">★ APPROVED ★</span>
              </div>

              <span className="absolute bottom-2 text-[10px] italic text-[#9ca3af] font-medium">
                Remarks and Company Stamp
              </span>
            </div>
          </div>
        </div>

        {/* ── FOOTER ADDRESS & CONTACT BOX ── */}
        <div className="mt-3 border-[1.5px] border-[#9ca3af] rounded-lg p-2.5 bg-white text-xs text-[#374151]">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
            {/* Phone Numbers */}
            <div className="text-left font-mono">
              <div className="font-bold text-[11px] sm:text-[12px] text-neutral-800 tracking-tight">
                (+966) 50 619 0760, 56 170 9857, 50 766 3326
              </div>
              <div className="font-bold text-[11px] sm:text-[12px] text-neutral-600 tracking-tight">
                (+٩٦٦) ٥٠ ٦١٩ ٠٧٦٠ - ٥٦ ١٧٠ ٩٨٥٧ - ٥٠ ٧٦٦ ٣٣٢٦
              </div>
            </div>

            {/* Street Address & Branches */}
            <div className="text-right text-[10px] sm:text-[11px] space-y-0.5">
              <div className="font-bold text-neutral-800" dir="rtl">
                شارع هارون الرشيد - السلي - الرياض - المملكة العربية السعودية - الفروع: الدمام - جدة
              </div>
              <div className="font-medium text-neutral-600">
                Haroon Al Rasheed St. - Suly - Riyadh - KSA - Branches: Dammam - Jeddah
              </div>
              <div className="flex items-center justify-end gap-3 text-[10px] text-neutral-700 font-mono pt-0.5">
                <span className="flex items-center gap-1">
                  <Mail className="w-3 h-3" />
                  <span>info@maalamalmudun.com</span>
                </span>
                <span>•</span>
                <span className="flex items-center gap-1 font-semibold text-[#c49a2c]">
                  <Globe className="w-3 h-3" />
                  <span>www.maalamalmudun.com</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Global CSS for Print Output */}
      <style jsx global>{`
        @media print {
          body {
            background-color: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .no-print {
            display: none !important;
          }
          .waybill-wrapper {
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
          }
          .waybill-sheet {
            max-width: 100% !important;
            width: 100% !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            padding: 10mm 12mm !important;
            margin: 0 !important;
            page-break-after: avoid !important;
            page-break-inside: avoid !important;
          }
          @page {
            size: A4 portrait;
            margin: 0;
          }
        }
      `}</style>
    </div>
  );
}
