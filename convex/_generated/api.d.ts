import type { ApiFromModules, FilterApi, FunctionReference } from "convex/server";
import type * as designs from "../designs.js";
import type * as orders from "../orders.js";

declare const fullApi: ApiFromModules<{
  designs: typeof designs;
  orders: typeof orders;
}>;

export declare const api: FilterApi<typeof fullApi, FunctionReference<any, "public">>;
export declare const internal: FilterApi<typeof fullApi, FunctionReference<any, "internal">>;
