import type { Capability } from "@dawnstudio/integrations/types";
import type { IntegrationConnectionView } from "../../../shared/contract";
import { useRpcMutation, useRpcQuery } from "./queries";

/** Integration connections of the open workspace, and what they can do. */

export const useProviders = () =>
	useRpcQuery("integrations.providers", undefined, { staleTime: Infinity });
export const useConnections = () => useRpcQuery("integrations.list");

/** Connections that can do `capability` and are usable on this computer. */
export function useCapable(capability: Capability): IntegrationConnectionView[] {
	const { data = [] } = useConnections();
	return data.filter(
		(connection) => connection.capabilities.includes(capability) && !connection.needsSecrets,
	);
}

export const useConnect = () => useRpcMutation("integrations.connect", ["integrations"]);
export const useSignIn = () => useRpcMutation("integrations.signIn", ["integrations"]);
export const useUpdateConnection = () => useRpcMutation("integrations.update", ["integrations"]);
export const useCheckConnection = () => useRpcMutation("integrations.check", ["integrations"]);
export const useDisconnect = () =>
	useRpcMutation("integrations.disconnect", ["integrations", "paymentLinks"]);

export const usePaymentLink = (invoiceId: string) => useRpcQuery("paymentLinks.get", { invoiceId });
const linkKeys = ["paymentLinks", "invoices"];
export const useCreatePaymentLink = () =>
	useRpcMutation("paymentLinks.create", [...linkKeys, "integrations"]);
export const useDeactivatePaymentLink = () => useRpcMutation("paymentLinks.deactivate", linkKeys);
