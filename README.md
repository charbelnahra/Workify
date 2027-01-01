# Workify – Project Management Platform

Workify is a full-stack collaborative project management platform designed to help teams organize projects, manage tasks, collaborate efficiently, and track progress in one place.

It provides shared project workspaces, task boards, team management, and real-time updates to make teamwork more organized and productive.

## Features

### Authentication & User Management
- User registration and login.
- Secure password hashing using bcrypt.
- JWT-based authentication with HTTP-only cookies.
- Protected routes and authenticated API endpoints.

### Project Management
- Create, edit, and delete projects.
- Add and remove project members using their email addresses.
- Role-based access control with Owner and Member roles.
- Project owners can manage project settings and members.
- Members can collaborate on project tasks.

### Task Management
- Create, edit, and delete tasks.
- Assign tasks to project members.
- Set task priorities and due dates.
- Add task descriptions and comments.
- Organize tasks using a Kanban board.
- Drag and drop tasks between columns.
- Track task statuses:
  - To Do
  - In Progress
  - Done
- Search, filter, and sort tasks.
- Organize tasks using customizable labels.
- Manage subtasks, checklists, and task dependencies.

### Collaboration & Productivity
- Real-time updates using WebSockets.
- Notifications for relevant project and task activities.
- Task comments and activity tracking.
- Calendar and timeline views.
- Responsive interface for desktop and mobile devices.
- Light and dark themes.

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Styling | Tailwind CSS |
| Backend | Next.js API Routes, Node.js |
| Database | PostgreSQL |
| ORM | Prisma ORM |
| Authentication | JWT, bcrypt |
| Real-Time Communication | WebSockets (ws) |
| Storage | Supabase |
| Validation | Zod |
| Drag and Drop | dnd-kit |
| Workflow & Version Control | Git, GitHub |

## Architecture

Workify uses a full-stack Next.js architecture.

- **Frontend:** React components built with Next.js and TypeScript.
- **Backend:** Next.js API routes handle authentication, project management, tasks, and collaboration.
- **Database:** PostgreSQL stores application data, with Prisma ORM handling database queries and relationships.
- **Authentication:** JWT tokens stored in HTTP-only cookies protect authenticated resources.
- **Real-Time Communication:** A custom Node.js server integrates Next.js with WebSockets to support real-time communication between connected users.

## Getting Started

Follow these instructions to run Workify locally.

### Prerequisites

Make sure you have the following installed:

- Node.js
- npm
- Git
- A PostgreSQL database (or a Supabase PostgreSQL project)

### 1. Clone the Repository

```bash
git clone https://github.com/charbelnahra/Workify.git
```

### 2. Navigate to the Project Directory

```bash
cd Workify
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the project root and add the following variables:

```env
DATABASE_URL="your_database_connection_url"
DIRECT_URL="your_direct_database_connection_url"

JWT_SECRET="your_jwt_secret"

SUPABASE_URL="your_supabase_project_url"
SUPABASE_SERVICE_ROLE_KEY="your_supabase_service_role_key"

ALLOWED_ORIGINS="http://localhost:3000"
```

Replace the placeholder values with your own credentials.

**Important:** Never commit your `.env` file or expose your database credentials, JWT secret, or Supabase service-role key.

### 5. Generate Prisma Client

```bash
npx prisma generate
```

### 6. Apply Database Migrations

```bash
npx prisma migrate dev
```

### 7. Start the Development Server

```bash
npm run dev
```

Open your browser and visit:

```text
http://localhost:3000
```

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Starts the development server |
| `npm run build` | Builds the application for production |
| `npm start` | Starts the production server |
| `npm run lint` | Runs ESLint |

## Real-Time Communication

Workify uses WebSockets to provide real-time communication between users.

The custom Node.js server handles WebSocket connections through the `/ws` endpoint.

Authenticated users can join project-specific rooms, allowing relevant project updates to be shared with connected members without requiring manual page refreshes.

## Security

Workify incorporates several security practices:

- Password hashing with bcrypt.
- JWT-based authentication.
- HTTP-only authentication cookies.
- Protected API routes.
- Project membership verification.
- Role-based authorization.
- Input validation using Zod.
- Environment variables for sensitive configuration.

## Future Improvements

Potential future enhancements include:

- Expanded reporting and analytics.
- Additional project collaboration tools.
- Further improvements to task and timeline management.
