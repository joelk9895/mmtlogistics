export const prismaState = {
  userFindUnique: async (_args: any): Promise<any> => null,
  userUpsert: async (args: any): Promise<any> => ({
    id: 'usr-1',
    ...args?.create,
  }),
  vehicleCategoryUpsert: async (args: any): Promise<any> => ({
    id: 'cat-1',
    ...args?.create,
  }),
  driverFindUnique: async (_args: any): Promise<any> => null,
  driverUpdate: async (args: any): Promise<any> => ({
    id: args?.where?.id || args?.where?.employeeId || 'drv-1',
    ...args?.data,
  }),
  driverCreate: async (args: any): Promise<any> => ({
    id: 'drv-' + (args?.data?.employeeId || '1'),
    ...args?.data,
  }),
  driverFindMany: async (_args: any): Promise<any[]> => [],
  customerFindUnique: async (_args: any): Promise<any> => null,
  customerFindMany: async (_args: any): Promise<any[]> => [],
  customerUpdate: async (args: any): Promise<any> => ({
    id: args?.where?.id || args?.where?.accountNumber || 'cus-1',
    ...args?.data,
  }),
  customerCreate: async (args: any): Promise<any> => ({
    id: 'cus-' + (args?.data?.accountNumber || '1'),
    ...args?.data,
  }),
  platformSettingsFindUnique: async (_args: any): Promise<any> => null,
  platformSettingsUpsert: async (args: any): Promise<any> => ({
    id: 'default',
    ...args?.create,
  }),
  driverLeaveCount: async (_args: any): Promise<number> => 0,
  driverExpenseCount: async (_args: any): Promise<number> => 0,
  maintenanceRecordCount: async (_args: any): Promise<number> => 0,
  driverGroupBy: async (_args: any): Promise<any[]> => [],
  vehicleGroupBy: async (_args: any): Promise<any[]> => [],
  customerGroupBy: async (_args: any): Promise<any[]> => [],
  orderGroupBy: async (_args: any): Promise<any[]> => [],
  driverLeaveFindMany: async (_args: any): Promise<any[]> => [],
  driverExpenseFindMany: async (_args: any): Promise<any[]> => [],
  driverExpenseAggregate: async (_args: any): Promise<any> => ({ _sum: { amount: 0 } }),
  maintenanceRecordFindMany: async (_args: any): Promise<any[]> => [],
  maintenanceRecordCreate: async (args: any): Promise<any> => ({
    id: 'maint-1',
    ...args?.data,
  }),
  vehicleUpdate: async (args: any): Promise<any> => ({
    id: args?.where?.id || args?.where?.fleetNumber || 'veh-1',
    ...args?.data,
  }),
  vehicleCreate: async (args: any): Promise<any> => ({
    id: 'veh-' + (args?.data?.fleetNumber || '1'),
    ...args?.data,
  }),
  vehicleFindUnique: async (_args: any): Promise<any> => null,
  vehicleInspectionCreate: async (args: any): Promise<any> => ({
    id: 'insp-1',
    ...args?.data,
  }),
  orderFindFirst: async (_args: any): Promise<any> => null,
  orderFindUnique: async (_args: any): Promise<any> => null,
  orderFindMany: async (_args: any): Promise<any[]> => [],
  orderCreate: async (args: any): Promise<any> => ({
    id: 'ord-1',
    trackingNumber: 'TRK-100001',
    ...args?.data,
  }),
  orderUpdate: async (args: any): Promise<any> => ({
    id: args?.where?.id || 'ord-1',
    ...args?.data,
  }),
  vendorFindFirst: async (_args: any): Promise<any> => null,
  vendorFindUnique: async (_args: any): Promise<any> => null,
  vendorFindMany: async (_args: any): Promise<any[]> => [],
  vendorCreate: async (args: any): Promise<any> => ({
    id: 'vnd-1',
    vendorCode: 'VND-001',
    ...args?.data,
  }),
  vendorUpdate: async (args: any): Promise<any> => ({
    id: args?.where?.id || 'vnd-1',
    ...args?.data,
  }),
  vendorDelete: async (args: any): Promise<any> => ({
    id: args?.where?.id || 'vnd-1',
  }),
  driverDocumentFindMany: async (_args: any): Promise<any[]> => [],
  driverDocumentFindFirst: async (_args: any): Promise<any> => null,
  driverDocumentCreate: async (args: any): Promise<any> => ({
    id: 'ddoc-1',
    createdAt: new Date('2026-12-05T00:00:00Z'),
    ...args?.data,
  }),
  driverDocumentUpdate: async (args: any): Promise<any> => ({
    id: args?.where?.id || 'ddoc-1',
    createdAt: new Date('2026-12-05T00:00:00Z'),
    ...args?.data,
  }),
  driverDocumentDelete: async (args: any): Promise<any> => ({
    id: args?.where?.id || 'ddoc-1',
  }),
  driverDocumentDeleteMany: async (_args: any): Promise<any> => ({ count: 0 }),
  vehicleDocumentFindMany: async (_args: any): Promise<any[]> => [],
  vehicleDocumentCreate: async (args: any): Promise<any> => ({
    id: 'vdoc-1',
    createdAt: new Date('2026-12-05T00:00:00Z'),
    ...args?.data,
  }),
};

const prisma = {
  user: {
    findUnique: (args: any) => prismaState.userFindUnique(args),
    upsert: (args: any) => prismaState.userUpsert(args),
  },
  vehicleCategory: {
    upsert: (args: any) => prismaState.vehicleCategoryUpsert(args),
  },
  driver: {
    findUnique: (args: any) => prismaState.driverFindUnique(args),
    update: (args: any) => prismaState.driverUpdate(args),
    create: (args: any) => prismaState.driverCreate(args),
    findMany: (args: any) => prismaState.driverFindMany(args),
    groupBy: (args: any) => prismaState.driverGroupBy(args),
  },
  driverLeave: {
    count: (args: any) => prismaState.driverLeaveCount(args),
    findMany: (args: any) => prismaState.driverLeaveFindMany(args),
  },
  driverExpense: {
    count: (args: any) => prismaState.driverExpenseCount(args),
    findMany: (args: any) => prismaState.driverExpenseFindMany(args),
    aggregate: (args: any) => prismaState.driverExpenseAggregate(args),
  },
  customer: {
    findUnique: (args: any) => prismaState.customerFindUnique(args),
    findMany: (args: any) => prismaState.customerFindMany(args),
    update: (args: any) => prismaState.customerUpdate(args),
    create: (args: any) => prismaState.customerCreate(args),
    groupBy: (args: any) => prismaState.customerGroupBy(args),
  },
  platformSettings: {
    findUnique: (args: any) => prismaState.platformSettingsFindUnique(args),
    upsert: (args: any) => prismaState.platformSettingsUpsert(args),
  },
  maintenanceRecord: {
    create: (args: any) => prismaState.maintenanceRecordCreate(args),
    count: (args: any) => prismaState.maintenanceRecordCount(args),
    findMany: (args: any) => prismaState.maintenanceRecordFindMany(args),
  },
  vehicle: {
    findUnique: (args: any) => prismaState.vehicleFindUnique(args),
    update: (args: any) => prismaState.vehicleUpdate(args),
    create: (args: any) => prismaState.vehicleCreate(args),
    groupBy: (args: any) => prismaState.vehicleGroupBy(args),
  },
  vehicleInspection: {
    create: (args: any) => prismaState.vehicleInspectionCreate(args),
  },
  order: {
    findFirst: (args: any) => prismaState.orderFindFirst(args),
    findUnique: (args: any) => prismaState.orderFindUnique(args),
    findMany: (args: any) => prismaState.orderFindMany(args),
    create: (args: any) => prismaState.orderCreate(args),
    update: (args: any) => prismaState.orderUpdate(args),
    groupBy: (args: any) => prismaState.orderGroupBy(args),
  },
  vendor: {
    findFirst: (args: any) => prismaState.vendorFindFirst(args),
    findUnique: (args: any) => prismaState.vendorFindUnique(args),
    findMany: (args: any) => prismaState.vendorFindMany(args),
    create: (args: any) => prismaState.vendorCreate(args),
    update: (args: any) => prismaState.vendorUpdate(args),
    delete: (args: any) => prismaState.vendorDelete(args),
  },
  driverDocument: {
    findMany: (args: any) => prismaState.driverDocumentFindMany(args),
    findFirst: (args: any) => prismaState.driverDocumentFindFirst(args),
    create: (args: any) => prismaState.driverDocumentCreate(args),
    update: (args: any) => prismaState.driverDocumentUpdate(args),
    delete: (args: any) => prismaState.driverDocumentDelete(args),
    deleteMany: (args: any) => prismaState.driverDocumentDeleteMany(args),
  },
  vehicleDocument: {
    findMany: (args: any) => prismaState.vehicleDocumentFindMany(args),
    create: (args: any) => prismaState.vehicleDocumentCreate(args),
  },
};

export default prisma;
