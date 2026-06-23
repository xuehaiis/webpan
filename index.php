<?php
header('X-Content-Type-Options: nosniff');

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

if ($path === '/api/categories') {
    send_json(get_categories());
}

if ($path === '/api/resources') {
    send_json(list_resources());
}

if ($path === '/api/resources/code') {
    $id = isset($_GET['id']) ? intval($_GET['id']) : 0;
    $disk = isset($_GET['disk']) ? trim($_GET['disk']) : '';
    $code = get_extract_code($id, $disk);
    if ($code === '') {
        send_json(array('ok' => false, 'message' => 'No code'), 404);
    }
    send_json(array('ok' => true, 'code' => $code));
}

if ($path === '/api/resources/link') {
    require_post();
    $payload = read_json_body();
    $id = isset($payload['id']) ? intval($payload['id']) : 0;
    $disk = isset($payload['disk']) ? trim($payload['disk']) : '';
    $unlock = isset($payload['unlock']) ? trim($payload['unlock']) : '';
    send_json(get_protected_link($id, $disk, $unlock));
}

if ($path === '/api/resources/create') {
    require_post();
    $payload = read_json_body();
    $resource = create_resource($payload);
    send_json(array('ok' => true, 'resource' => public_resource($resource)));
}

if ($path === '/api/resources/view') {
    $id = isset($_GET['id']) ? intval($_GET['id']) : 0;
    $disk = isset($_GET['disk']) ? trim($_GET['disk']) : '';
    $unlock = isset($_GET['unlock']) ? trim($_GET['unlock']) : '';
    $result = get_protected_link($id, $disk, $unlock);
    if (empty($result['ok']) || empty($result['url'])) {
        http_response_code(403);
        header('Content-Type: text/plain; charset=utf-8');
        echo isset($result['message']) ? $result['message'] : 'Forbidden';
        exit;
    }
    header('Location: ' . $result['url']);
    exit;
}

if ($path === '/static/style.css') {
    send_file(__DIR__ . '/frontend/style.css', 'text/css; charset=utf-8');
}

if ($path === '/static/app.js') {
    send_file(__DIR__ . '/frontend/app.js', 'application/javascript; charset=utf-8');
}

send_file(__DIR__ . '/frontend/index.html', 'text/html; charset=utf-8');

function data_file()
{
    $dir = __DIR__ . '/data';
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    return $dir . '/resources.json';
}

function access_file()
{
    $dir = __DIR__ . '/data';
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    return $dir . '/ip_access.json';
}

function get_categories()
{
    return array(
        array('id' => 'all', 'name' => '全部'),
        array('id' => 'course', 'name' => '课程教程'),
        array('id' => 'software', 'name' => '软件工具'),
        array('id' => 'book', 'name' => '电子书'),
        array('id' => 'design', 'name' => '素材模板'),
        array('id' => 'media', 'name' => '影音资源'),
        array('id' => 'other', 'name' => '其他'),
    );
}

function seed_resources()
{
    return array(
        array(
            'id' => 1,
            'title' => 'Office 效率模板合集',
            'category' => 'design',
            'description' => 'PPT、Excel、Word 常用模板，适合办公和学习场景。',
            'tags' => '模板,办公,效率',
            'baidu_url' => 'https://pan.baidu.com/s/example-office',
            'baidu_code' => '8p9x',
            'quark_url' => 'https://pan.quark.cn/s/example-office',
            'quark_code' => '',
            'raw_text' => '',
            'views' => 128,
            'created_at' => date('Y-m-d H:i:s', time() - 86400),
        ),
        array(
            'id' => 2,
            'title' => '零基础剪辑入门教程',
            'category' => 'course',
            'description' => '适合新手的剪辑学习资料，包含基础操作和案例练习。',
            'tags' => '教程,剪辑,学习',
            'baidu_url' => 'https://pan.baidu.com/s/example-edit',
            'baidu_code' => 'k2m4',
            'quark_url' => '',
            'quark_code' => '',
            'raw_text' => '',
            'views' => 76,
            'created_at' => date('Y-m-d H:i:s', time() - 3600),
        ),
    );
}

function read_resources()
{
    $file = data_file();
    if (!is_file($file)) {
        write_resources(seed_resources());
    }
    $json = file_get_contents($file);
    $items = json_decode($json, true);
    return is_array($items) ? $items : array();
}

function write_resources($items)
{
    file_put_contents(
        data_file(),
        json_encode(array_values($items), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT),
        LOCK_EX
    );
}

function list_resources()
{
    $items = read_resources();
    usort($items, function ($a, $b) {
        return intval($b['id']) - intval($a['id']);
    });
    return array_map('public_resource', $items);
}

function public_resource($item)
{
    $item['has_baidu'] = isset($item['baidu_url']) && trim($item['baidu_url']) !== '';
    $item['has_quark'] = isset($item['quark_url']) && trim($item['quark_url']) !== '';
    $item['has_baidu_code'] = isset($item['baidu_code']) && trim($item['baidu_code']) !== '';
    $item['has_quark_code'] = isset($item['quark_code']) && trim($item['quark_code']) !== '';
    unset($item['baidu_url']);
    unset($item['quark_url']);
    unset($item['baidu_code']);
    unset($item['quark_code']);
    unset($item['raw_text']);
    return $item;
}

function read_json_body()
{
    $payload = json_decode(file_get_contents('php://input'), true);
    return is_array($payload) ? $payload : array();
}

function require_post()
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        send_json(array('ok' => false, 'message' => 'Method not allowed'), 405);
    }
}

function create_resource($payload)
{
    $raw_text = isset($payload['raw_text']) ? trim($payload['raw_text']) : '';
    $title = isset($payload['title']) ? trim($payload['title']) : '';
    $category = isset($payload['category']) ? trim($payload['category']) : 'other';
    $description = isset($payload['description']) ? trim($payload['description']) : '';
    $tags = isset($payload['tags']) ? trim($payload['tags']) : '';
    $parsed = parse_share_text($raw_text);

    if ($title === '') {
        $title = $parsed['title'] !== '' ? $parsed['title'] : '未命名资源';
    }
    if ($description === '') {
        $description = summarize_resource($raw_text, $title);
    }
    if ($category === '' || $category === 'auto') {
        $category = guess_category($title . ' ' . $description . ' ' . $tags . ' ' . $raw_text);
    }

    $items = read_resources();
    $next_id = 1;
    foreach ($items as $item) {
        $next_id = max($next_id, intval($item['id']) + 1);
    }

    $resource = array(
        'id' => $next_id,
        'title' => $title,
        'category' => $category,
        'description' => $description,
        'tags' => $tags,
        'baidu_url' => $parsed['baidu_url'],
        'baidu_code' => $parsed['baidu_code'],
        'quark_url' => $parsed['quark_url'],
        'quark_code' => $parsed['quark_code'],
        'raw_text' => $raw_text,
        'views' => 0,
        'created_at' => date('Y-m-d H:i:s'),
    );

    array_unshift($items, $resource);
    write_resources($items);
    return $resource;
}

function parse_share_text($text)
{
    $result = array(
        'title' => '',
        'baidu_url' => '',
        'baidu_code' => '',
        'quark_url' => '',
        'quark_code' => '',
    );

    if (preg_match('/https?:\/\/pan\.baidu\.com\/[^\s，。；,;]+/iu', $text, $match)) {
        $result['baidu_url'] = trim($match[0]);
    }
    if (preg_match('/https?:\/\/(?:pan\.quark\.cn|drive\.uc\.cn)\/[^\s，。；,;]+/iu', $text, $match)) {
        $result['quark_url'] = trim($match[0]);
    }
    if (preg_match('/(?:提取码|提取碼|密码|密碼|code)[:：\s]*([A-Za-z0-9]{4,8})/iu', $text, $match)) {
        if ($result['baidu_url'] !== '') {
            $result['baidu_code'] = $match[1];
        } else {
            $result['quark_code'] = $match[1];
        }
    }
    if (preg_match('/[「《](.*?)[」》]/u', $text, $match)) {
        $result['title'] = trim($match[1]);
    } else {
        $clean = preg_replace('/https?:\/\/\S+/iu', '', $text);
        $clean = preg_replace('/(?:提取码|提取碼|密码|密碼|code)[:：\s]*[A-Za-z0-9]{4,8}/iu', '', $clean);
        $clean = trim(preg_replace('/\s+/u', ' ', $clean));
        if ($clean !== '') {
            $result['title'] = mb_substr_safe($clean, 0, 28);
        }
    }

    return $result;
}

function summarize_resource($raw_text, $title)
{
    $text = trim(preg_replace('/\s+/u', ' ', $raw_text));
    if ($text === '') {
        return '免费分享的网盘资源，点击下方按钮即可前往保存。';
    }
    if ($title !== '') {
        $text = str_replace($title, '', $text);
    }
    $text = preg_replace('/https?:\/\/\S+/iu', '', $text);
    $text = preg_replace('/(?:提取码|提取碼|密码|密碼|code)[:：\s]*[A-Za-z0-9]{4,8}/iu', '', $text);
    $text = preg_replace('/我用.*?网盘分享了[「《]?[」》]?/u', '', $text);
    $text = preg_replace('/链接[:：]?/u', '', $text);
    $text = trim($text);
    return $text !== '' ? mb_substr_safe($text, 0, 80) : '免费分享的网盘资源，点击下方按钮即可前往保存。';
}

function guess_category($text)
{
    $rules = array(
        'course' => array('教程', '课程', '学习', '训练营', '网课'),
        'software' => array('软件', '工具', '安装包', '插件', '激活'),
        'book' => array('电子书', '书籍', 'PDF', 'epub', '读书'),
        'design' => array('素材', '模板', '设计', 'PPT', '海报'),
        'media' => array('电影', '影视', '音乐', '纪录片', '视频'),
    );
    foreach ($rules as $category => $words) {
        foreach ($words as $word) {
            if (stripos($text, $word) !== false) {
                return $category;
            }
        }
    }
    return 'other';
}

function track_view($id, $disk)
{
    $items = read_resources();
    $url = '';
    foreach ($items as &$item) {
        if (intval($item['id']) === $id) {
            if ($disk === 'baidu') {
                $url = isset($item['baidu_url']) ? $item['baidu_url'] : '';
            }
            if ($disk === 'quark') {
                $url = isset($item['quark_url']) ? $item['quark_url'] : '';
            }
            if ($url !== '') {
                $item['views'] = intval($item['views']) + 1;
            }
            break;
        }
    }
    unset($item);
    if ($url !== '') {
        write_resources($items);
    }
    return $url;
}

function get_protected_link($id, $disk, $unlock)
{
    $url = find_resource_url($id, $disk);
    if ($url === '') {
        return array('ok' => false, 'message' => '资源链接不存在');
    }

    $ip = client_ip();
    $access = read_access_log();
    $key = sha1($ip);
    $now = date('Y-m-d H:i:s');
    if (!isset($access[$key])) {
        $access[$key] = array(
            'ip' => $ip,
            'free_used' => false,
            'free_used_at' => '',
            'unlocks' => array(),
        );
    }

    if (!$access[$key]['free_used']) {
        $access[$key]['free_used'] = true;
        $access[$key]['free_used_at'] = $now;
        write_access_log($access);
        track_view($id, $disk);
        return array(
            'ok' => true,
            'url' => $url,
            'mode' => 'free',
            'message' => '本 IP 免费提取次数已使用',
        );
    }

    if ($unlock === 'wechat' || $unlock === 'ad') {
        $access[$key]['unlocks'][] = array(
            'resource_id' => $id,
            'disk' => $disk,
            'method' => $unlock,
            'created_at' => $now,
        );
        write_access_log($access);
        track_view($id, $disk);
        return array(
            'ok' => true,
            'url' => $url,
            'mode' => $unlock,
            'message' => $unlock === 'wechat' ? '已通过微信扫码解锁' : '已通过广告解锁',
        );
    }

    return array(
        'ok' => false,
        'need_unlock' => true,
        'message' => '本 IP 免费提取次数已用完，请扫码注册或看广告后继续提取',
    );
}

function find_resource_url($id, $disk)
{
    $items = read_resources();
    foreach ($items as $item) {
        if (intval($item['id']) === $id) {
            if ($disk === 'baidu') {
                return isset($item['baidu_url']) ? trim($item['baidu_url']) : '';
            }
            if ($disk === 'quark') {
                return isset($item['quark_url']) ? trim($item['quark_url']) : '';
            }
        }
    }
    return '';
}

function client_ip()
{
    $keys = array('HTTP_X_FORWARDED_FOR', 'HTTP_CLIENT_IP', 'REMOTE_ADDR');
    foreach ($keys as $key) {
        if (!empty($_SERVER[$key])) {
            $parts = explode(',', $_SERVER[$key]);
            return trim($parts[0]);
        }
    }
    return '0.0.0.0';
}

function read_access_log()
{
    $file = access_file();
    if (!is_file($file)) {
        return array();
    }
    $data = json_decode(file_get_contents($file), true);
    return is_array($data) ? $data : array();
}

function write_access_log($data)
{
    file_put_contents(
        access_file(),
        json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT),
        LOCK_EX
    );
}

function get_extract_code($id, $disk)
{
    $items = read_resources();
    foreach ($items as $item) {
        if (intval($item['id']) === $id) {
            if ($disk === 'baidu') {
                return isset($item['baidu_code']) ? trim($item['baidu_code']) : '';
            }
            if ($disk === 'quark') {
                return isset($item['quark_code']) ? trim($item['quark_code']) : '';
            }
        }
    }
    return '';
}

function mb_substr_safe($text, $start, $length)
{
    if (function_exists('mb_substr')) {
        return mb_substr($text, $start, $length, 'UTF-8');
    }
    return substr($text, $start, $length);
}

function send_json($data, $status = 200)
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function send_file($file, $content_type)
{
    if (!is_file($file)) {
        http_response_code(404);
        header('Content-Type: text/plain; charset=utf-8');
        echo 'Not found';
        exit;
    }
    header('Content-Type: ' . $content_type);
    readfile($file);
    exit;
}
