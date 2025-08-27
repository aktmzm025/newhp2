const express = require('express');
const mysql = require('mysql2');
const bcrypt = require('bcrypt');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;

// 미들웨어 설정
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 정적 파일 제공 설정 (HTML, CSS, JS 파일들)
app.use(express.static(__dirname));

// MySQL 연결 설정 (환경변수 사용)
const db = mysql.createConnection({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'testgame'
});

// 데이터베이스 연결 테스트
db.connect((err) => {
  if (err) {
    console.error('데이터베이스 연결 실패:', err);
    return;
  }
  console.log('MySQL 데이터베이스에 성공적으로 연결되었습니다.');
});

// 기본 라우트 - index.html로 리다이렉트
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// API 테스트 라우트
app.get('/api/test', (req, res) => {
  res.json({ message: 'API 테스트 성공!' });
});

// 데이터베이스 연결 테스트 API
app.get('/api/db-test', (req, res) => {
  db.query('SELECT 1 + 1 AS result', (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '데이터베이스 쿼리 실패', 
        details: err.message 
      });
    }
    res.json({ 
      message: '데이터베이스 연결 성공!', 
      result: results[0].result 
    });
  });
});

// 캐릭터 목록 조회 API
app.get('/api/characters', (req, res) => {
  db.query('SELECT * FROM CharacterDB', (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '캐릭터 조회 실패', 
        details: err.message 
      });
    }
    res.json(results);
  });
});

// 몬스터 목록 조회 API (세션별)
app.get('/api/monsters/:session', (req, res) => {
  const { session } = req.params;
  const query = 'SELECT * FROM MonsterDB WHERE Session = ? AND Type = "Common"';
  
  db.query(query, [session], (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '몬스터 조회 실패', 
        details: err.message 
      });
    }
    res.json(results);
  });
});

// 스킬 목록 조회 API
app.get('/api/skills', (req, res) => {
  db.query('SELECT * FROM SkillDB', (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '스킬 조회 실패', 
        details: err.message 
      });
    }
    res.json(results);
  });
});

// 사용자 정보 조회 API
app.get('/api/users/:id', (req, res) => {
  const { id } = req.params;
  const query = 'SELECT ID, gold, Owned_SkinID FROM UserDB WHERE ID = ?';
  
  db.query(query, [id], (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '사용자 조회 실패', 
        details: err.message 
      });
    }
    
    if (results.length === 0) {
      return res.status(404).json({ 
        error: '사용자를 찾을 수 없습니다' 
      });
    }
    
    res.json(results[0]);
  });
});

// 아이디 중복체크 API
app.post('/api/check-id', (req, res) => {
  const { id } = req.body;
  
  if (!id) {
    return res.status(400).json({ error: '아이디를 입력해주세요' });
  }

  const query = 'SELECT ID FROM UserDB WHERE ID = ?';
  db.query(query, [id], (err, results) => {
    if (err) {
      return res.status(500).json({ error: '서버 오류' });
    }
    
    res.json({ 
      available: results.length === 0,
      message: results.length === 0 ? '사용 가능한 아이디입니다' : '이미 사용 중인 아이디입니다'
    });
  });
});

// 닉네임 중복체크 API
app.post('/api/check-nickname', (req, res) => {
  const { nickname } = req.body;
  
  if (!nickname) {
    return res.status(400).json({ error: '닉네임을 입력해주세요' });
  }

  const query = 'SELECT nickname FROM UserDB WHERE nickname = ?';
  db.query(query, [nickname], (err, results) => {
    if (err) {
      return res.status(500).json({ error: '서버 오류' });
    }
    
    res.json({ 
      available: results.length === 0,
      message: results.length === 0 ? '사용 가능한 닉네임입니다' : '이미 사용 중인 닉네임입니다'
    });
  });
});

// 회원가입 API
app.post('/api/signup', async (req, res) => {
  const { id, nickname, email, password, birthDate, gender } = req.body;
  
  // 입력 데이터 검증
  if (!id || !nickname || !email || !password) {
    return res.status(400).json({
      error: '필수 필드를 모두 입력해주세요',
      required: ['id', 'nickname', 'email', 'password']
    });
  }

  try {
    // 아이디 및 닉네임 중복 체크 (각각 따로 확인)
    const checkIdQuery = 'SELECT ID FROM UserDB WHERE ID = ?';
    const checkNicknameQuery = 'SELECT nickname FROM UserDB WHERE nickname = ?';
    
    // Promise를 사용하여 동시에 확인
    const [idResults, nicknameResults] = await Promise.all([
      new Promise((resolve, reject) => {
        db.query(checkIdQuery, [id], (err, results) => {
          if (err) reject(err);
          else resolve(results);
        });
      }),
      new Promise((resolve, reject) => {
        db.query(checkNicknameQuery, [nickname], (err, results) => {
          if (err) reject(err);
          else resolve(results);
        });
      })
    ]);

    // 중복 체크
    if (idResults.length > 0) {
      return res.status(409).json({ error: '이미 존재하는 아이디입니다' });
    }
    
    if (nicknameResults.length > 0) {
      return res.status(409).json({ error: '이미 존재하는 닉네임입니다' });
    }

    try {
      // 비밀번호 해싱
      const hashedPassword = await bcrypt.hash(password, 10);
      
      // UserDB에 사용자 정보 저장
      const insertUserQuery = `
        INSERT INTO UserDB (ID, nickname, email, Password, birth_date, gender, gold, Owned_SkinID) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `;
      const initialGold = 1000;
      const initialSkins = JSON.stringify(['SKIN_001']); // 올바른 JSON 형식
      
      db.query(insertUserQuery, [
        id, nickname, email, hashedPassword, 
        birthDate || null, gender || null, 
        initialGold, initialSkins
      ], (err, result) => {
        if (err) {
          console.error('UserDB 삽입 오류:', err);
          return res.status(500).json({
            error: '회원가입 실패',
            details: err.message
          });
        }

        // PlayerDB에 게임 데이터 초기화
        const insertPlayerQuery = `
          INSERT INTO PlayerDB 
          (Player_ID, Using_Character, curr_hp, max_hp, atk, luck, WhereSession, WhereStage, EventAtk, EventCurrHp, EventMaxHp, Using_Skill, Own_Skill) 
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        
        const initialSkills = JSON.stringify(['SKILL_001', 'SKILL_002', 'SKILL_003', 'SKILL_004']);
        
        db.query(insertPlayerQuery, [
          id, '전사', 100, 100, 20, 8, 'Fire', 1, 0, 0, 0, initialSkills, initialSkills
        ], (err, playerResult) => {
          if (err) {
            console.error('PlayerDB 초기화 실패:', err);
          }

          res.status(201).json({
            message: '회원가입이 완료되었습니다',
            user: {
              id: id,
              nickname: nickname,
              email: email,
              gold: initialGold
            }
          });
        });
      });

    } catch (hashError) {
      res.status(500).json({
        error: '비밀번호 처리 실패',
        details: hashError.message
      });
    }

  } catch (error) {
    console.error('회원가입 오류:', error);
    res.status(500).json({
      error: '서버 오류',
      details: error.message
    });
  }
});

// 로그인 API - 이메일로 로그인
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  
  if (!email || !password) {
    return res.status(400).json({
      error: '이메일과 비밀번호를 입력해주세요'
    });
  }

  const query = 'SELECT ID, nickname, email, Password, birth_date, gender, gold, Owned_SkinID, join_date FROM UserDB WHERE email = ?';
  
  db.query(query, [email], async (err, results) => {
    if (err) {
      console.error('로그인 쿼리 오류:', err);
      return res.status(500).json({
        error: '로그인 처리 실패',
        details: err.message
      });
    }

    if (results.length === 0) {
      return res.status(401).json({
        error: '존재하지 않는 이메일입니다'
      });
    }

    const user = results[0];

    try {
      const isValidPassword = await bcrypt.compare(password, user.Password);
      
      if (!isValidPassword) {
        return res.status(401).json({
          error: '비밀번호가 올바르지 않습니다'
        });
      }

      // PlayerDB에서 게임 데이터 조회
      const playerQuery = 'SELECT * FROM PlayerDB WHERE Player_ID = ?';
      
      db.query(playerQuery, [user.ID], (err, playerResults) => {
        if (err) {
          console.error('플레이어 데이터 조회 실패:', err);
        }

        // JSON 파싱 안전하게 처리
        let ownedSkins = [];
        try {
          if (user.Owned_SkinID) {
            ownedSkins = JSON.parse(user.Owned_SkinID);
          }
        } catch (jsonError) {
          console.error('JSON 파싱 오류:', jsonError);
          ownedSkins = ['SKIN_001'];
        }

        res.json({
          message: '로그인 성공',
          user: {
            id: user.ID,
            nickname: user.nickname,
            email: user.email,
            birthDate: user.birth_date,
            gender: user.gender,
            joinDate: user.join_date,
            gold: user.gold,
            ownedSkins: ownedSkins,
            playerData: playerResults[0] || null
          }
        });
      });

    } catch (compareError) {
      console.error('비밀번호 비교 오류:', compareError);
      res.status(500).json({
        error: '비밀번호 확인 실패',
        details: compareError.message
      });
    }
  });
});

// 모든 HTML 페이지에 대한 라우트 처리
const htmlPages = [
  'game-info.html',
  'gacha-shop.html', 
  'community.html',
  'media.html',
  'customer-service.html',
  'login.html',
  'signup.html',
  'profile.html'
];

htmlPages.forEach(page => {
  app.get(`/${page.replace('.html', '')}`, (req, res) => {
    res.sendFile(path.join(__dirname, page));
  });
});

// 404 에러 처리 - 존재하지 않는 페이지 요청 시
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'index.html'));
});

// 서버 시작
app.listen(PORT, () => {
  console.log(`=================================`);
  console.log(`🚀 서버가 포트 ${PORT}에서 실행 중입니다.`);
  console.log(`🌐 http://localhost:${PORT} 에서 확인할 수 있습니다.`);
  console.log(`📁 정적 파일 경로: ${__dirname}`);
  console.log(`=================================`);
});

// 에러 핸들링
process.on('uncaughtException', (err) => {
  console.error('처리되지 않은 예외:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('처리되지 않은 Promise 거부:', reason);
  process.exit(1);
});