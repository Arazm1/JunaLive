package com.junalive.demo.controller;

import java.security.Principal;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.junalive.demo.dto.admin.AdminUserDTO;
import com.junalive.demo.dto.admin.AdminUserRequest;
import com.junalive.demo.service.AdminUserService;

import jakarta.validation.Valid;

/** User management for the admin panel. Every endpoint here is admin-only. */
@RestController
@RequestMapping("/api/v1/admin/users")
@PreAuthorize("hasRole('ADMIN')")
public class AdminUserController {

    private final AdminUserService service;

    public AdminUserController(AdminUserService service) {
        this.service = service;
    }

    @GetMapping
    public List<AdminUserDTO> list() {
        return service.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AdminUserDTO create(@Valid @RequestBody AdminUserRequest request) {
        return service.create(request);
    }

    @PutMapping("/{id}")
    public AdminUserDTO update(@PathVariable Integer id,
                               @Valid @RequestBody AdminUserRequest request,
                               Principal principal) {
        return service.update(id, request, principal.getName());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Boolean>> delete(@PathVariable Integer id, Principal principal) {
        service.delete(id, principal.getName());
        return ResponseEntity.ok(Map.of("success", true));
    }
}
