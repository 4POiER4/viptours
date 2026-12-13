export const staffRoles={
  editor:"Редактор контента",analyst:"Аналитик отчётов",
  crm_manager:"Менеджер CRM",crm_head:"Руководитель CRM",crm_marketing:"Маркетолог CRM",
} as const;
export type StaffRole=keyof typeof staffRoles;
