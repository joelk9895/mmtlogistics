import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { compressImageForFolder } from '@/utils/image-compression';
import type { DriverChecklistItem, DriverChecklistSummary } from '@/utils/driver-documents';

const DEFAULT_HOST = 'https://mmtlogistics.amplify.app';

const TOKEN_KEY = 'driver_auth_token';
const SERVER_URL_KEY = 'driver_server_url';
const DEFAULT_REQUEST_TIMEOUT_MS = 15000;
const UPLOAD_REQUEST_TIMEOUT_MS = 60000;
const MAX_CACHED_RESPONSES = 50;
const STORAGE_URL_CACHE_TTL_MS = 45 * 60 * 1000;

export interface DriverUserResponse {
  id: string;
  email: string;
  role: string;
  driverId?: string;
}

export interface LoginResponse {
  token?: string;
  user?: DriverUserResponse;
}

export interface DriverDocumentItem {
  id: string;
  docType?: string;
  documentType?: string;
  title: string;
  fileUrl?: string | null;
  referenceNo?: string | null;
  issueDate?: string | null;
  expiryDate?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface DriverProfileResponse {
  user?: DriverUserResponse;
  driver?: {
    id: string;
    employeeId: string;
    firstName: string;
    lastName: string;
    phone: string;
    status: string;
    monthlyAllowance?: number | null;
    salary?: number | null;
    primaryVehicle?: {
      id: string;
      licensePlate: string;
      make: string;
      model: string;
      year?: number | null;
      currentOdometerKm?: number | null;
      vehicleType?: string | null;
      fleetNumber?: string | null;
      status?: string | null;
      vehicleDocuments?: DriverDocumentItem[];
    } | null;
  };
}

export interface DriverDocumentsResponse {
  driverDocuments?: DriverDocumentItem[];
  checklist?: DriverChecklistItem[];
  summary?: DriverChecklistSummary | null;
  identityOverview?: {
    iqamaNumber?: string | null;
    iqamaExpiryDate?: string | null;
    nationalIdNumber?: string | null;
    borderNumber?: string | null;
    passportNumber?: string | null;
    passportExpiryDate?: string | null;
    visaType?: string | null;
    visaExpiryDate?: string | null;
    contractNumber?: string | null;
    contractEndDate?: string | null;
    licenseNumber?: string | null;
    licenseType?: string | null;
    licenseExpiryDate?: string | null;
    hazmatCertified?: boolean;
    defensiveDrivingCert?: boolean;
    waselRegistrationNumber?: string | null;
    tgaCardNumber?: string | null;
    tgaCardExpiry?: string | null;
    medicalCertExpiry?: string | null;
    medicalCertificateUrl?: string | null;
    medicalFitness?: string | null;
    drugTestDate?: string | null;
    drugTestResult?: string | null;
    backgroundCheckStatus?: string | null;
    saudiPoliceCheck?: string | null;
    homeCountryClearance?: string | null;
    documentUrls?: Record<string, string>;
  } | null;
  vehicle?: {
    id: string;
    fleetNumber?: string | null;
    licensePlate: string;
    make: string;
    model: string;
    year?: number;
    istimaraNumber?: string | null;
    istimaraExpiry?: string | null;
    insuranceProvider?: string | null;
    insurancePolicyNo?: string | null;
    insuranceExpiryDate?: string | null;
    tgaOperationCardNumber?: string | null;
    tgaOperationCardExpiry?: string | null;
    lastMvpiDate?: string | null;
    nextMvpiDate?: string | null;
    mvpiResult?: string | null;
    waselConnected?: boolean;
    vehicleDocuments?: DriverDocumentItem[];
  } | null;
}

export interface DriverVehicleResponse {
  hasAssignedVehicle?: boolean;
  vehicle?: {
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
  } | null;
  health?: {
    kmUntilService: number | null;
    daysUntilService: number | null;
    isServiceDue: boolean;
    isIstimaraExpiring: boolean;
    isMvpiExpiring: boolean;
    activeMaintenanceCount: number;
    lastInspectionDate?: string | null;
    lastInspectionResult?: string | null;
  } | null;
  maintenanceRecords?: {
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
  }[];
  inspections?: {
    id: string;
    inspectionType: string;
    inspectedBy?: string | null;
    date: string;
    overallResult: string;
    failReasons?: string | null;
    odometerKm?: number | null;
    notes?: string | null;
  }[];
}

export interface DriverLeavesResponse {
  leaves?: {
    id: string;
    startDate: string;
    endDate: string;
    reason: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    createdAt: string;
  }[];
  leaveBalance?: {
    allowance: number;
    approvedDays: number;
    pendingDays: number;
    remaining: number;
    year: number;
  } | null;
}

export interface DriverJobsResponse {
  orders?: Record<string, unknown>[];
}

export interface DriverExpensesResponse {
  expenses?: Record<string, unknown>[];
}

function isValidRemoteUrl(url: string | null): url is string {
  return Boolean(url && !url.includes('localhost') && !url.includes('10.0.2.2'));
}

class ApiService {
  private baseUrl: string = DEFAULT_HOST;
  private token: string | null = null;
  private inFlightGetRequests = new Map<string, Promise<unknown>>();
  private cachedGetResponses = new Map<string, { etag: string; data: unknown }>();
  private resolvedStorageUrls = new Map<string, { url: string; expiresAt: number }>();
  private timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS;

  clearResponseCache() {
    this.cachedGetResponses.clear();
    this.resolvedStorageUrls.clear();
  }

  setRequestTimeoutMs(timeoutMs: number) {
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      this.timeoutMs = timeoutMs;
    }
  }

  getRequestTimeoutMs(): number {
    return this.timeoutMs;
  }

  async init() {
    try {
      if (Platform.OS !== 'web') {
        const [savedUrl, savedToken] = await Promise.all([
          SecureStore.getItemAsync(SERVER_URL_KEY),
          SecureStore.getItemAsync(TOKEN_KEY),
        ]);
        this.baseUrl = isValidRemoteUrl(savedUrl) ? savedUrl : DEFAULT_HOST;
        if (savedToken) {
          this.token = savedToken;
        }
      } else {
        const savedUrl = localStorage.getItem(SERVER_URL_KEY);
        const savedToken = localStorage.getItem(TOKEN_KEY);
        this.baseUrl = isValidRemoteUrl(savedUrl) ? savedUrl : DEFAULT_HOST;
        if (savedToken) {
          this.token = savedToken;
        }
      }
    } catch {
      this.baseUrl = DEFAULT_HOST;
    }
  }

  async setServerUrl(url: string) {
    this.baseUrl = url.replace(/\/$/, '');
    this.cachedGetResponses.clear();
    this.resolvedStorageUrls.clear();
    if (Platform.OS !== 'web') {
      await SecureStore.setItemAsync(SERVER_URL_KEY, this.baseUrl);
    } else {
      localStorage.setItem(SERVER_URL_KEY, this.baseUrl);
    }
  }

  getServerUrl(): string {
    return this.baseUrl;
  }

  async setToken(token: string | null) {
    this.token = token;
    this.inFlightGetRequests.clear();
    this.cachedGetResponses.clear();
    this.resolvedStorageUrls.clear();
    if (Platform.OS !== 'web') {
      if (token) {
        await SecureStore.setItemAsync(TOKEN_KEY, token);
      } else {
        await SecureStore.deleteItemAsync(TOKEN_KEY);
      }
    } else {
      if (token) {
        localStorage.setItem(TOKEN_KEY, token);
      } else {
        localStorage.removeItem(TOKEN_KEY);
      }
    }
  }

  getToken(): string | null {
    return this.token;
  }

  isAuthenticated(): boolean {
    return !!this.token;
  }

  private storeCachedResponse(cacheKey: string, etag: string, data: unknown) {
    if (this.cachedGetResponses.has(cacheKey)) {
      this.cachedGetResponses.delete(cacheKey);
    }
    while (this.cachedGetResponses.size >= MAX_CACHED_RESPONSES) {
      const oldestKey = this.cachedGetResponses.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.cachedGetResponses.delete(oldestKey);
    }
    this.cachedGetResponses.set(cacheKey, { etag, data });
  }

  private async executeRequest<T>(url: string, options: RequestInit, cacheKey?: string): Promise<T> {
    const incomingHeaders = (options.headers as Record<string, string>) || {};
    const skipLocalCache =
      incomingHeaders['Cache-Control'] === 'no-cache' || incomingHeaders['cache-control'] === 'no-cache';
    const cachedEntry = cacheKey && !skipLocalCache ? this.cachedGetResponses.get(cacheKey) : undefined;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(cachedEntry ? { 'If-None-Match': cachedEntry.etag } : {}),
      ...incomingHeaders,
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        headers,
        signal: options.signal ?? controller.signal,
      });

      if (response.status === 304 && cachedEntry) {
        return cachedEntry.data as T;
      }

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || data.message || `Request failed with status ${response.status}`);
      }

      const responseEtag = response.headers?.get('etag');
      if (cacheKey && responseEtag) {
        this.storeCachedResponse(cacheKey, responseEtag, data);
      }

      return data as T;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('Request timed out. Check your connection and try again.');
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private async request<T = unknown>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    const method = (options.method || 'GET').toUpperCase();

    if (method === 'GET' && !options.signal) {
      const cacheKey = `${this.token || 'anon'}:${url}`;
      const existingRequest = this.inFlightGetRequests.get(cacheKey);
      if (existingRequest) {
        return existingRequest as Promise<T>;
      }

      const pendingRequest = this.executeRequest<T>(url, options, cacheKey).finally(() => {
        this.inFlightGetRequests.delete(cacheKey);
      });
      this.inFlightGetRequests.set(cacheKey, pendingRequest);
      return pendingRequest;
    }

    if (method !== 'GET') {
      this.cachedGetResponses.clear();
    }

    return this.executeRequest<T>(url, options);
  }

  async login(email: string, password: string): Promise<LoginResponse> {
    const res = await this.request<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    if (res.token) {
      await this.setToken(res.token);
    }
    return res;
  }

  async logout() {
    try {
      await this.request('/api/auth/logout', { method: 'POST' }).catch(() => {});
    } finally {
      await this.setToken(null);
    }
  }

  async getProfile(): Promise<DriverProfileResponse> {
    return this.request<DriverProfileResponse>('/api/driver/me');
  }

  async sendLocation(coords: { latitude: number; longitude: number; speed?: number | null; heading?: number | null }) {
    return this.request('/api/driver/location', {
      method: 'POST',
      body: JSON.stringify(coords),
    });
  }

  async getJobs(status?: string, bypassCache = false): Promise<DriverJobsResponse> {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.request<DriverJobsResponse>(
      `/api/driver/jobs${query}`,
      bypassCache ? { headers: { 'Cache-Control': 'no-cache' } } : {}
    );
  }

  async updateJobStatus(
    orderId: string,
    payload: {
      status?: string;
      notes?: string;
      podStatus?: string;
      receiver?: string;
      actualPickup?: string;
      actualDelivery?: string;
      unloadingFinishedAt?: string;
      attachmentReferences?: string;
      completedLocationId?: string;
      locationNotes?: string;
      deliveryStatus?: string;
      driverLatitude?: number;
      driverLongitude?: number;
      pickupDistanceMeters?: number;
      driverSignature?: string;
      receiverSignature?: string;
    }
  ) {
    return this.request(`/api/driver/jobs/${orderId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async resolveStorageUrl(uri: string): Promise<string> {
    if (!uri) {
      return uri;
    }

    if (!uri.includes('/api/storage')) {
      if (uri.startsWith('/uploads/')) {
        return `${this.baseUrl}${uri}`;
      }
      return uri;
    }

    const cacheKey = `${this.baseUrl}:${uri}`;
    const cached = this.resolvedStorageUrls.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.url;
    }

    const parsedPath = uri.startsWith('http://') || uri.startsWith('https://')
      ? new URL(uri).pathname + new URL(uri).search
      : uri;
    const separator = parsedPath.includes('?') ? '&' : '?';

    try {
      const result = await this.executeRequest<{ url?: string }>(
        `${this.baseUrl}${parsedPath}${separator}mode=url`,
        { method: 'GET' }
      );
      if (result.url) {
        const resolved = result.url.startsWith('/') ? `${this.baseUrl}${result.url}` : result.url;
        if (this.resolvedStorageUrls.size >= MAX_CACHED_RESPONSES) {
          const oldestKey = this.resolvedStorageUrls.keys().next().value;
          if (oldestKey !== undefined) {
            this.resolvedStorageUrls.delete(oldestKey);
          }
        }
        this.resolvedStorageUrls.set(cacheKey, {
          url: resolved,
          expiresAt: Date.now() + STORAGE_URL_CACHE_TTL_MS,
        });
        return resolved;
      }
    } catch {
    }

    return uri.startsWith('/') ? `${this.baseUrl}${uri}` : uri;
  }

  async uploadFile(
    fileUri: string,
    fileName?: string,
    mimeType?: string,
    folder: string = 'general'
  ): Promise<{ success?: boolean; url: string; key?: string; provider?: string; wasCompressed?: boolean }> {
    const prepared = await compressImageForFolder(
      fileUri,
      mimeType || 'image/jpeg',
      folder,
      fileName
    );
    const name = prepared.fileName;
    const type = prepared.mimeType;

    const authHeaders: Record<string, string> = {};
    if (this.token) {
      authHeaders['Authorization'] = `Bearer ${this.token}`;
    }

    try {
      const presignResponse = await this.executeRequest<{
        mode?: 's3' | 'local';
        uploadUrl?: string;
        headers?: Record<string, string>;
        url?: string;
        key?: string;
      }>(`${this.baseUrl}/api/upload/presign`, {
        method: 'POST',
        body: JSON.stringify({
          filename: name,
          contentType: type,
          sizeBytes: 1024,
          folder,
        }),
      });

      if (presignResponse.mode === 's3' && presignResponse.uploadUrl && presignResponse.url) {
        const localResponse = await fetch(prepared.uri);
        const fileBlob = await localResponse.blob();
        const s3PutResponse = await fetch(presignResponse.uploadUrl, {
          method: 'PUT',
          headers: presignResponse.headers || { 'Content-Type': type },
          body: fileBlob,
        });
        if (s3PutResponse.ok) {
          return {
            success: true,
            url: presignResponse.url,
            key: presignResponse.key,
            provider: 's3',
            wasCompressed: prepared.wasCompressed,
          };
        }
      }
    } catch {
    }

    const formData = new FormData();
    formData.append('folder', folder);

    if (Platform.OS === 'web') {
      const response = await fetch(prepared.uri);
      const blob = await response.blob();
      formData.append('file', blob, name);
    } else {
      formData.append('file', {
        uri: prepared.uri,
        name,
        type,
      } as unknown as Blob);
    }

    const controller = new AbortController();
    const uploadTimeoutMs = Math.max(this.timeoutMs, UPLOAD_REQUEST_TIMEOUT_MS);
    const timeoutId = setTimeout(() => controller.abort(), uploadTimeoutMs);

    try {
      const url = `${this.baseUrl}/api/upload`;
      const res = await fetch(url, {
        method: 'POST',
        headers: authHeaders,
        body: formData,
        signal: controller.signal,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || err.message || `Failed to upload file (HTTP ${res.status})`);
      }

      const uploaded = (await res.json()) as {
        success?: boolean;
        url: string;
        key?: string;
        provider?: string;
        wasCompressed?: boolean;
      };
      return {
        ...uploaded,
        wasCompressed: prepared.wasCompressed || Boolean(uploaded.wasCompressed),
      };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('Upload timed out. Check your connection and try again.');
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async getAllowance() {
    return this.request('/api/driver/allowance');
  }

  async getExpenses(): Promise<DriverExpensesResponse> {
    return this.request<DriverExpensesResponse>('/api/driver/expenses');
  }

  async createExpense(payload: {
    category: string;
    amount: number;
    description?: string;
    receiptUrl?: string;
    date?: string;
    orderId?: string;
    liters?: number;
    odometerKm?: number;
    station?: string;
  }) {
    return this.request('/api/driver/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getDocuments(bypassCache = false): Promise<DriverDocumentsResponse> {
    return this.request<DriverDocumentsResponse>(
      '/api/driver/documents',
      bypassCache ? { headers: { 'Cache-Control': 'no-cache' } } : {}
    );
  }

  async uploadDocument(payload: {
    docType: string;
    title: string;
    fileUrl?: string;
    referenceNo?: string;
    issueDate?: string;
    expiryDate?: string;
    notes?: string;
    forVehicle?: boolean;
    replaceExistingType?: boolean;
  }) {
    return this.request('/api/driver/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getLeaves(): Promise<DriverLeavesResponse> {
    return this.request<DriverLeavesResponse>('/api/driver/leave');
  }

  async getScheduleAndLeaves() {
    return this.request('/api/driver/schedule');
  }

  async requestLeave(payload: { startDate: string; endDate: string; reason: string }) {
    return this.request('/api/driver/leave', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getAssignedVehicle(): Promise<DriverVehicleResponse> {
    return this.request<DriverVehicleResponse>('/api/driver/vehicle');
  }

  async reportVehicleMaintenance(payload: {
    title: string;
    description?: string;
    type?: string;
    category?: string;
    severity?: string;
    odometerAtService?: number;
    photoUrl?: string;
  }) {
    return this.request('/api/driver/vehicle/maintenance', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async submitVehicleInspection(payload: {
    inspectionType: 'PRE_TRIP' | 'POST_TRIP';
    checklist: Record<string, 'PASS' | 'WARN' | 'FAIL'>;
    overallResult: 'PASS' | 'WARN' | 'FAIL';
    failReasons?: string;
    odometerKm?: number;
    notes?: string;
  }) {
    return this.request('/api/driver/vehicle/inspection', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateVehicleOdometer(odometerKm: number) {
    return this.request('/api/driver/vehicle/odometer', {
      method: 'PATCH',
      body: JSON.stringify({ odometerKm }),
    });
  }
}

export const api = new ApiService();
