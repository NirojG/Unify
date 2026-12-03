<?php
// Copy OUTSIDE every document root. Point UNIFY_AUTH_CONFIG to that absolute path.
// Set real values privately. Never place this configured file in source control.
return [
    'base_url' => 'https://your-domain.example',
    'dsn' => 'mysql:host=localhost;dbname=YOUR_DATABASE;charset=utf8mb4',
    'db_user' => '',
    'db_password' => '',
    'mail_from' => 'accounts@your-domain.example',
    'mail_transport' => 'mail',
    'google_client_id' => '',
    'google_client_secret' => '',
    'allow_loopback_http' => false,
    // Optional administrator addresses, validated against verified account email.
    'admin_emails' => [],
    // Optional private AI configuration file, containing provider credentials.
    'ai_config' => '',
    // Private PDO configuration for the existing jobs database (read-only account recommended).
    'jobs_config' => '',
    'academic_provider' => 'preview',
];
