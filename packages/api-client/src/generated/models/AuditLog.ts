/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
export type AuditLog = {
    id: string;
    created_at: string;
    action: string;
    resource_type: string;
    resource_id: string;
    request_id: string;
    metadata: Record<string, any>;
    /**
     * Who made the change. system covers schedulers and actors deleted since.
     */
    actor_type: AuditLog.actor_type;
    /**
     * Name of the person or API key. Empty for system.
     */
    actor_name: string;
};
export namespace AuditLog {
    /**
     * Who made the change. system covers schedulers and actors deleted since.
     */
    export enum actor_type {
        USER = 'user',
        API_KEY = 'api_key',
        SYSTEM = 'system',
    }
}

