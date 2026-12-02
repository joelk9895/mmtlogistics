import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const { createJiti } = require('jiti');
const jiti = createJiti(import.meta.url, {
  alias: {
    '@': webRoot,
  },
});

const {
  buildPlatformSettingsData,
  buildVehicleCategoryList,
  buildUserDataList,
  buildDriverDataList,
  buildVehicleDataList,
  buildCustomerDataList,
  buildVendorDataList,
  buildOrderDataList,
  seedDatabase,
} = jiti(path.join(webRoot, 'prisma/seed-data.ts')) as typeof import('../prisma/seed-data');

const mockPrismaModule = jiti(path.join(webRoot, '__tests__/mocks/prisma.ts')) as { default: any };
const mockPrisma = mockPrismaModule.default;

describe('prisma/seed-data: buildPlatformSettingsData', () => {
  it('returns valid singleton platform settings with Saudi Arabia defaults', () => {
    const settings = buildPlatformSettingsData();

    assert.equal(settings.id, 'default');
    assert.equal(settings.companyName, 'MMT Logistics Co.');
    assert.equal(settings.currency, 'SAR');
    assert.equal(settings.timezone, 'Asia/Riyadh');
    assert.equal(settings.defaultAnnualLeaveDays, 21);
  });
});

describe('prisma/seed-data: buildVehicleCategoryList', () => {
  it('returns all fifteen vehicle categories with unique slugs', () => {
    const categories = buildVehicleCategoryList();

    assert.equal(categories.length, 15);
    const slugs = new Set(categories.map((category) => category.slug));
    assert.equal(slugs.size, 15);
    assert.ok(slugs.has('RIGID_TRUCK'));
    assert.ok(slugs.has('ARTICULATED_TRUCK'));
    assert.ok(slugs.has('REFRIGERATED'));
    assert.ok(slugs.has('FLATBED'));
  });
});

describe('prisma/seed-data: buildUserDataList', () => {
  it('creates admin, driver, and customer users with assigned password hashes', () => {
    const users = buildUserDataList({
      adminHash: 'hashed-admin',
      driverHash: 'hashed-driver',
      customerHash: 'hashed-customer',
    });

    assert.equal(users.length, 5);
    const adminUser = users.find((user) => user.email === 'admin@mmt.com');
    assert.ok(adminUser);
    assert.equal(adminUser.role, 'ADMIN');
    assert.equal(adminUser.password, 'hashed-admin');

    const driverUser = users.find((user) => user.email === 'driver@mmt.com');
    assert.ok(driverUser);
    assert.equal(driverUser.role, 'DRIVER');
    assert.equal(driverUser.password, 'hashed-driver');

    const customerUser = users.find((user) => user.email === 'customer@mmt.com');
    assert.ok(customerUser);
    assert.equal(customerUser.role, 'CUSTOMER');
    assert.equal(customerUser.password, 'hashed-customer');
  });
});

describe('prisma/seed-data: buildDriverDataList', () => {
  it('returns drivers with sequential employee IDs and Saudi licensing details', () => {
    const drivers = buildDriverDataList();

    assert.equal(drivers.length, 5);
    for (const driver of drivers) {
      assert.match(driver.employeeId, /^DRV-\d{3}$/);
      assert.ok(driver.firstName.length > 0);
      assert.ok(driver.lastName.length > 0);
      assert.ok(driver.phone.startsWith('+966'));
      assert.ok(driver.licenseNumber.length > 0);
    }
  });
});

describe('prisma/seed-data: buildVehicleDataList', () => {
  it('assigns driver IDs to vehicles when matching IDs are provided in context', () => {
    const driverIds = {
      'DRV-001': 'driver-qahtani-id',
      'DRV-002': 'driver-kumar-id',
    };

    const vehicles = buildVehicleDataList(driverIds);

    assert.equal(vehicles.length, 5);
    const actros = vehicles.find((vehicle) => vehicle.fleetNumber === 'VH-001');
    assert.ok(actros);
    assert.equal(actros.assignedDriverId, 'driver-qahtani-id');

    const reefer = vehicles.find((vehicle) => vehicle.fleetNumber === 'VH-004');
    assert.ok(reefer);
    assert.equal(reefer.assignedDriverId, 'driver-kumar-id');
  });
});

describe('prisma/seed-data: buildCustomerDataList', () => {
  it('returns enterprise customers with valid ten-digit CR and fifteen-digit VAT numbers', () => {
    const customers = buildCustomerDataList();

    assert.equal(customers.length, 5);
    for (const customer of customers) {
      assert.match(customer.accountNumber, /^CUS-\d{3}$/);
      assert.match(customer.crNumber, /^\d{10}$/);
      assert.match(customer.vatNumber, /^\d{15}$/);
      assert.ok(customer.creditLimitSar > 0);
    }
  });
});

describe('prisma/seed-data: buildVendorDataList', () => {
  it('returns outsourced fleet providers with valid codes, CR numbers, and Saudi IBANs', () => {
    const vendors = buildVendorDataList();

    assert.equal(vendors.length, 7);
    for (const vendor of vendors) {
      assert.match(vendor.vendorCode, /^VND-\d{3}$/);
      assert.match(vendor.crNumber, /^\d{10}$/);
      assert.match(vendor.vatNumber, /^\d{15}$/);
      assert.ok(vendor.ibanNumber?.startsWith('SA'));
      assert.ok((vendor.fleetSize ?? 0) > 0);
      assert.ok(vendor.vehicleTypesOffered && vendor.vehicleTypesOffered.length > 0);
      assert.ok(vendor.serviceRegions && vendor.serviceRegions.length > 0);
    }
  });
});

describe('prisma/seed-data: buildOrderDataList', () => {
  it('constructs multi-stop orders correctly for company fleet and outsourced providers', () => {
    const context = {
      customerIds: { 'CUS-001': 'cus-arm', 'CUS-002': 'cus-alm', 'CUS-003': 'cus-sbc', 'CUS-004': 'cus-noon', 'CUS-005': 'cus-pnd' },
      vendorIds: { 'VND-001': 'vnd-maj', 'VND-002': 'vnd-bah', 'VND-003': 'vnd-bin', 'VND-004': 'vnd-bas', 'VND-005': 'vnd-hal', 'VND-006': 'vnd-yam' },
      driverIds: { 'DRV-001': 'drv-1', 'DRV-002': 'drv-2', 'DRV-003': 'drv-3', 'DRV-004': 'drv-4', 'DRV-005': 'drv-5' },
      vehicleIds: { 'VH-001': 'veh-1', 'VH-002': 'veh-2', 'VH-003': 'veh-3', 'VH-004': 'veh-4', 'VH-005': 'veh-5' },
    };

    const orders = buildOrderDataList(context);

    assert.ok(orders.length >= 10);
    const companyOrders = orders.filter((order) => order.serviceProvider === 'COMPANY');
    const outsourcedOrders = orders.filter((order) => order.serviceProvider === 'OUTSOURCE');

    assert.ok(companyOrders.length >= 5);
    assert.ok(outsourcedOrders.length >= 5);

    for (const order of outsourcedOrders) {
      assert.ok(order.vendorId);
      assert.ok(order.serviceProviderName);
      assert.ok(order.externalDriverName);
      assert.ok(order.externalVehicleNumber);
      assert.ok(order.locations.length >= 2);
    }

    for (const order of companyOrders) {
      assert.ok(order.assignedVehicleId);
      assert.ok(order.assignedDriverId);
      assert.ok(order.locations.length >= 2);
    }
  });
});

describe('prisma/seed-data: seedDatabase execution', () => {
  it('executes database seed operations and returns record summary counts', async () => {
    const summary = await seedDatabase(mockPrisma as any);

    assert.equal(summary.settingsSeeded, 1);
    assert.equal(summary.categoriesCount, 15);
    assert.equal(summary.usersCount, 5);
    assert.equal(summary.driversCount, 5);
    assert.equal(summary.vehiclesCount, 5);
    assert.equal(summary.customersCount, 5);
    assert.equal(summary.vendorsCount, 7);
    assert.ok(summary.ordersCount >= 10);
  });
});
