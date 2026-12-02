import prisma from '@/lib/prisma';
import WaybillDocument from '@/components/WaybillDocument';
import { formatWaybillDataFromOrder, WaybillData, SAMPLE_WAYBILL_DATA } from '@/lib/waybill';

interface WaybillPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ print?: string }>;
}

export default async function WaybillPrintPage({ params, searchParams }: WaybillPageProps) {
  const { id } = await params;
  const { print } = await searchParams;

  let waybillData: WaybillData = SAMPLE_WAYBILL_DATA;

  if (id && id !== 'sample') {
    try {
      const order = await prisma.order.findFirst({
        where: {
          OR: [
            { id },
            { trackingNumber: id },
            { waybillNumber: id },
          ],
        },
        include: {
          customer: {
            select: {
              id: true,
              companyName: true,
              accountNumber: true,
              email: true,
              phone: true,
            },
          },
          driver: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              phone: true,
              employeeId: true,
              iqamaNumber: true,
              nationalIdNumber: true,
            },
          },
          vehicle: {
            select: {
              id: true,
              licensePlate: true,
              vehicleType: true,
              fleetNumber: true,
              make: true,
              model: true,
            },
          },
          locations: {
            orderBy: { sequence: 'asc' },
          },
        },
      });

      if (order) {
        waybillData = formatWaybillDataFromOrder(order);
      }
    } catch (err) {
      console.error('Failed to load order for waybill:', err);
    }
  }

  return (
    <div className="min-h-screen bg-neutral-100 py-6 px-3 sm:px-6 flex flex-col items-center justify-start print:bg-white print:p-0">
      <WaybillDocument data={waybillData} autoPrint={print === '1'} />
    </div>
  );
}
