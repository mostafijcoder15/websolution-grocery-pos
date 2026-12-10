# WebSolution Grocery POS

A modern **Multi-Tenant Grocery Point of Sale (POS) and SaaS Management System** built with Laravel 13, React 19, Inertia.js, TypeScript, and Tailwind CSS.

The platform is designed to help grocery businesses manage their operations through a centralized SaaS application, with company-specific data isolation and flexible deployment options.

## 🚀 Technology Stack

| Technology | Version / Purpose |
|---|---|
| PHP | 8.3+ |
| Laravel | 13 |
| React.js | 19 |
| Inertia.js | 3 |
| TypeScript | 5.7+ |
| Tailwind CSS | 4 |
| MySQL | Database |
| Vite Plus | Frontend tooling |

## ✨ Project Overview

WebSolution Grocery POS is designed as a scalable SaaS platform for grocery businesses.

Key architectural goals:

- Multi-company SaaS architecture.
- Centralized company management.
- Company-specific data isolation.
- Flexible domain and hosting configurations.
- Modern and responsive user interface.
- Maintainable application architecture.

## 🏗️ Architecture

The application is designed to support multiple deployment models:

1. **Shared Hosting:** Multiple companies operating on a shared application and database.
2. **Separate Domains:** Multiple companies using their own domains with centralized database management.
3. **Independent Hosting:** Companies operating on separate hosting environments.

## 🛠️ Requirements

- PHP 8.3 or higher
- Composer
- Node.js and npm
- MySQL 8.0+
- Git

## ⚙️ Installation Guide

### 1. Clone Repository

```bash
git clone https://github.com/mostafijcoder15/websolution-grocery-pos.git

cd websolution-grocery-pos
```

### 2. Install Dependencies

```bash
composer install
npm install
```

### 3. Environment Configuration

```bash
cp .env.example .env
```

Generate application key:

```bash
php artisan key:generate
```

### 4. Database Configuration

Create a MySQL database and update your `.env` file:

```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=grocery_pos
DB_USERNAME=root
DB_PASSWORD=
```

### 5. Run Migrations

```bash
php artisan migrate
```

### 6. Start Development Server

```bash
composer run dev
```

Alternatively, run the backend and frontend separately:

```bash
php artisan serve
```

```bash
npm run dev
```

Application URL:

```text
http://127.0.0.1:8000
```

## 📦 Production Build

```bash
npm run build
```

## 🔐 Security

- Keep environment variables private.
- Never commit production credentials.
- Use company-level data isolation.
- Follow secure authentication and authorization practices.

## 👨‍💻 Author

**Md. Mostafijur Rahman**

Senior Software Engineer | Full Stack Developer

- GitHub: https://github.com/mostafijcoder15
- Project: https://github.com/mostafijcoder15/websolution-grocery-pos

## 📄 License

See the repository license file for licensing and usage permissions.
