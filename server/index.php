<?php
declare(strict_types=1);
require __DIR__ . '/lib.php';
if (is_file(__DIR__ . '/community.php')) require __DIR__ . '/community.php';
if (is_file(__DIR__ . '/assistant.php')) require __DIR__ . '/assistant.php';
if (is_file(__DIR__ . '/jobs.php')) require __DIR__ . '/jobs.php';
if (is_file(__DIR__ . '/academics.php')) require __DIR__ . '/academics.php';
if (is_file(__DIR__ . '/chat.php')) require __DIR__ . '/chat.php';
if (is_file(__DIR__ . '/social.php')) require __DIR__ . '/social.php';
if (is_file(__DIR__ . '/network.php')) require __DIR__ . '/network.php';
unify_dispatch();
