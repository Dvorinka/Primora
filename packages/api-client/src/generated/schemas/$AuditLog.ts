/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
export const $AuditLog = {
    properties: {
        id: {
            type: 'string',
            isRequired: true,
            format: 'uuid',
        },
        created_at: {
            type: 'string',
            isRequired: true,
            format: 'date-time',
        },
        action: {
            type: 'string',
            isRequired: true,
        },
        resource_type: {
            type: 'string',
            isRequired: true,
        },
        resource_id: {
            type: 'string',
            isRequired: true,
        },
        request_id: {
            type: 'string',
            isRequired: true,
        },
        metadata: {
            type: 'dictionary',
            contains: {
                properties: {
                },
            },
            isRequired: true,
        },
        actor_type: {
            type: 'Enum',
            isRequired: true,
        },
        actor_name: {
            type: 'string',
            description: `Name of the person or API key. Empty for system.`,
            isRequired: true,
        },
    },
} as const;
