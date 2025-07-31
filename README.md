# Mackinaw Center - Regulatory Compliance Platform

A React-based regulatory compliance dashboard for tracking Michigan state regulations with AI-powered assistance.

## Project info

**URL**: https://lovable.dev/projects/60c332ab-ea43-4a5c-9e96-677a6b30fa97

## Setup

### Prerequisites
- Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

### Environment Variables

Create a `.env` file in the root directory with your Supabase credentials:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

**Current Supabase Project Details:**
- Project ID: `jcfjsvbdugtabrvrbvgk`
- URL: `https://jcfjsvbdugtabrvrbvgk.supabase.co`
- Organization: BoostPanda

### Installation

```sh
# Step 1: Clone the repository
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory
cd mackinaw-center

# Step 3: Install dependencies
npm install

# Step 4: Start the development server
npm run dev
```

## Authentication

The application now uses **Supabase Authentication**:

- **Sign Up**: Create a new account with email and password
- **Sign In**: Login with existing credentials
- **Email Verification**: New users need to verify their email
- **Password Reset**: Available through Supabase auth
- **User Profiles**: Automatically created in the `profiles` table

### Database Schema

The following tables have been created in Supabase:

- `profiles` - User profiles extending auth.users
- `regulations` - Michigan state regulations
- `sources` - Data sources for regulations
- `agents` - AI agents for different regulatory domains
- `saved_regulations` - User bookmarks
- `chat_history` - Chat session history
- `chat_messages` - Individual chat messages

All tables have Row Level Security (RLS) enabled with appropriate policies.

## Technologies

- **Frontend**: React 18 with TypeScript
- **Authentication**: Supabase Auth
- **Database**: Supabase (PostgreSQL)
- **UI Framework**: shadcn/ui components with Tailwind CSS
- **Routing**: React Router DOM
- **State Management**: React Context API
- **Data Fetching**: TanStack React Query
- **Build Tool**: Vite

## How can I edit this code?

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/60c332ab-ea43-4a5c-9e96-677a6b30fa97) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.

## Deployment

Simply open [Lovable](https://lovable.dev/projects/60c332ab-ea43-4a5c-9e96-677a6b30fa97) and click on Share → Publish.

## Custom Domain

To connect a domain, navigate to Project > Settings > Domains and click Connect Domain.

Read more here: [Setting up a custom domain](https://docs.lovable.dev/tips-tricks/custom-domain#step-by-step-guide)
