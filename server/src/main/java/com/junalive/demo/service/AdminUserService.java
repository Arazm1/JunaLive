package com.junalive.demo.service;

import java.util.List;

import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.junalive.demo.dto.admin.AdminUserDTO;
import com.junalive.demo.dto.admin.AdminUserRequest;
import com.junalive.demo.entity.User;
import com.junalive.demo.repository.UserRepository;

@Service
public class AdminUserService {

    private static final int MIN_PASSWORD = 8;

    private final UserRepository repository;
    private final PasswordEncoder passwordEncoder;

    public AdminUserService(UserRepository repository, PasswordEncoder passwordEncoder) {
        this.repository = repository;
        this.passwordEncoder = passwordEncoder;
    }


    @Transactional(readOnly = true)
    public List<AdminUserDTO> list() {
        return repository.findAll(Sort.by("username")).stream()
            .map(AdminUserDTO::from)
            .toList();
    }


    @Transactional
    public AdminUserDTO create(AdminUserRequest req) {
        String username = req.username().trim();
        String email = req.email().trim().toLowerCase();

        if (isBlank(req.password())) {
            throw badRequest("Password is required");
        }
        checkPassword(req.password());
        checkUnique(username, email, null);

        User user = new User();
        user.setUsername(username);
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(req.password()));
        user.setRole(req.role());
        user.setStationCode(req.stationCode().trim().toUpperCase());

        return AdminUserDTO.from(repository.save(user));
    }


    /**
     * @param actingUsername the admin making the change. They can't rename themselves
     *                       (the login token is tied to the username) or drop their own admin role.
     */
    @Transactional
    public AdminUserDTO update(Integer id, AdminUserRequest req, String actingUsername) {
        User user = find(id);
        String username = req.username().trim();
        String email = req.email().trim().toLowerCase();

        boolean self = user.getUsername().equals(actingUsername);
        if (self && !username.equals(user.getUsername())) {
            throw badRequest("You can't change your own username while logged in");
        }
        if (self && !"ADMIN".equals(req.role())) {
            throw badRequest("You can't remove your own admin role");
        }
        checkUnique(username, email, id);

        user.setUsername(username);
        user.setEmail(email);
        user.setRole(req.role());
        user.setStationCode(req.stationCode().trim().toUpperCase());

        if (!isBlank(req.password())) {
            checkPassword(req.password());
            user.setPassword(passwordEncoder.encode(req.password()));
        }

        return AdminUserDTO.from(repository.save(user));
    }


    @Transactional
    public void delete(Integer id, String actingUsername) {
        User user = find(id);
        if (user.getUsername().equals(actingUsername)) {
            throw badRequest("You can't delete your own account");
        }
        repository.delete(user);
    }


    private User find(Integer id) {
        return repository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }

    private void checkUnique(String username, String email, Integer ownId) {
        repository.findByUsername(username)
            .filter(u -> !u.getId().equals(ownId))
            .ifPresent(u -> { throw new ResponseStatusException(HttpStatus.CONFLICT, "Username is already taken"); });

        repository.findByEmail(email)
            .filter(u -> !u.getId().equals(ownId))
            .ifPresent(u -> { throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already in use"); });
    }

    private void checkPassword(String password) {
        if (password.length() < MIN_PASSWORD) {
            throw badRequest("Password must be at least " + MIN_PASSWORD + " characters");
        }
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    private static ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
