import { z } from "zod";

export const createTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Task title must contain at least 2 characters")
    .max(150, "Task title cannot exceed 150 characters"),

  description: z
    .string()
    .trim()
    .max(2000, "Description cannot exceed 2000 characters")
    .optional(),

  assigneeId: z.string().uuid().nullable().optional(),

  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),

  dueDate: z.string().datetime().nullable().optional(),

  startDate: z.string().datetime().optional().nullable(),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(150).optional(),

  description: z.string().trim().max(2000).nullable().optional(),

  assigneeId: z.string().uuid().nullable().optional(),

  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),

  status: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional(),

  dueDate: z.string().datetime().nullable().optional(),

  startDate: z.string().datetime().optional().nullable(),

  position: z.number().int().min(0).optional(),
});

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
