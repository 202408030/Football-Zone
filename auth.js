
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('./db');

const router = express.Router();

// 회원가입 화면
router.get('/register', (req, res) => {
    res.render('register', { error: null });
});

// 회원가입 처리
router.post('/register', async (req, res) => {
    const { username, password, nickname } = req.body;

    if (!username || !password || !nickname ||
        username.length > 50 || nickname.length > 50 ||
        password.length < 8 ||
        Buffer.byteLength(password, 'utf8') > 72) {
        return res.render('register', {
            error: '입력 정보를 확인하세요. 비밀번호는 8자 이상이어야 합니다.'
        });
    }

    try {
        const hash = await bcrypt.hash(password, 10);

        await db.query(
            'INSERT INTO users (username, password_hash, nickname) VALUES (?, ?, ?)',
            [username, hash, nickname]
        );

        res.redirect('/login');

    } catch (error) {
        console.error(error);

        res.render('register', {
            error: error.code === 'ER_DUP_ENTRY'
                ? '이미 사용 중인 아이디입니다.'
                : '회원가입에 실패했습니다.'
        });
    }
});

// 로그인 화면
router.get('/login', (req, res) => {
    res.render('login', { error: null });
});

// 로그인 처리
router.post('/login', async (req, res) => {
    const { username, password } = req.body;

    try {
        const [users] = await db.query(
            'SELECT * FROM users WHERE username = ?',
            [username]
        );

        if (users.length === 0 ||
            !await bcrypt.compare(password, users[0].password_hash)) {
            return res.render('login', {
                error: '아이디 또는 비밀번호가 올바르지 않습니다.'
            });
        }

        req.session.regenerate(err => {
            if (err) {
                return res.status(500).send('로그인 오류');
            }

            req.session.user = {
                id: users[0].id,
                nickname: users[0].nickname
            };

            req.session.save(err => {
                if (err) {
                    return res.status(500).send('로그인 오류');
                }
                res.redirect('/');
            });
        });

    } catch (error) {
        console.error(error);
        res.status(500).send('로그인 오류');
    }
});

// 로그아웃
router.post('/logout', (req, res) => {
    req.session.destroy(err => {
        if (err) {
            return res.status(500).send('로그아웃 오류');
        }
        res.clearCookie('connect.sid');
        res.redirect('/');
    });
});

module.exports = router;
