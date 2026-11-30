export { useAuth } from './useAuth.js';
export { useRouter } from './useRouter.js';
export { useItems } from './useItems.js';
export { useSearch } from './useSearch.js';
export { useFileUpload } from './useFileUpload.js';
export { useCollections } from './useCollections.js';
export { useFields } from './useFields.js';
export { useUsers } from './useUsers.js';
export { useActivity } from './useActivity.js';
export { resolveApiBaseUrl, authHeaders } from './useServer.js';
export type { CollectionInfo, CollectionField } from './useCollections.js';
export { initSessionSync } from './useSessionSync.js';
export { fetchServerInfo } from './serverClient.js';
export {
	normalizeSession,
	normalizeServerInfo,
	normalizeUsers,
	normalizeCurrentUser,
	normalizeCollections,
	friendlyCollectionLabel,
	normalizeFiles,
	normalizeFile,
	normalizeFieldList,
	normalizeItemsList,
	normalizeActivityList,
	extractRefreshToken,
	toItemRequestBody,
	type NormalizedCollection,
	type NormalizedItemsList,
	type NormalizedField,
} from './apiCompat.js';
export { login, getStoredSession, storeSession, clearStoredSession, refreshSession } from './authClient.js';
export { register } from './registerClient.js';
export { handleSimulatedRequest, resetSimulatedApi } from './simulatedApi.js';
export type { LoginCredentials } from './authClient.js';
export type { RegisterData } from './registerClient.js';
export { useDeploymentNavigation } from './useDeploymentNavigation.js';
